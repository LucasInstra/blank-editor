import {
  HttpError,
  assertSameOrigin,
  fetchWithTimeout,
  getClientIp,
  json,
  readJson,
  sha256Hex,
  timingSafeEqualStr,
} from './http.js'
import {
  authMethods,
  findOrCreateUser,
  issueSession,
  normalizeEmail,
} from './accounts.js'

const EMAIL_CODE_TTL_MS = 10 * 60 * 1000
const EMAIL_RESEND_COOLDOWN_MS = 60 * 1000
const MAX_CODE_ATTEMPTS = 5
const EMAIL_BODY_LIMIT = 2048
const IP_WINDOW_MS = 10 * 60 * 1000
const IP_REQUEST_LIMIT = 10
const IP_VERIFY_LIMIT = 30

function generateCode() {
  // Rejection sampling removes modulo bias over 900,000 possible 6-digit codes.
  const limit = Math.floor(0x100000000 / 900000) * 900000
  const bytes = new Uint8Array(4)
  while (true) {
    crypto.getRandomValues(bytes)
    const value =
      ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0
    if (value < limit) return String(100000 + (value % 900000))
  }
}

function hashCode(env, email, code) {
  const pepper =
    env.EMAIL_CODE_SECRET || env.RESEND_API_KEY || env.BREVO_API_KEY || 'padly-email-otp'
  return sha256Hex(`${pepper}:${email}:${code}`)
}

async function enforceIpRateLimit(env, bucket, ip, limit, now) {
  if (!ip || ip === 'unknown') return
  const key = `${bucket}:${await sha256Hex(ip)}`
  try {
    await env.DB.prepare('DELETE FROM rate_limits WHERE reset_at <= ?').bind(now).run()
    const row = await env.DB.prepare(
      'SELECT count, reset_at FROM rate_limits WHERE key = ?'
    )
      .bind(key)
      .first()
    if (row && Number(row.reset_at) > now && Number(row.count) >= limit) {
      const wait = Math.max(1, Math.ceil((Number(row.reset_at) - now) / 1000))
      throw new HttpError(429, `Too many requests. Please wait ${wait}s.`, 'rate_limited')
    }
    const resetAt = now + IP_WINDOW_MS
    await env.DB.prepare(
      `INSERT INTO rate_limits (key, count, reset_at)
       VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN rate_limits.reset_at <= ? THEN 1 ELSE rate_limits.count + 1 END,
         reset_at = CASE WHEN rate_limits.reset_at <= ? THEN excluded.reset_at ELSE rate_limits.reset_at END`
    )
      .bind(key, resetAt, now, now)
      .run()
  } catch (err) {
    if (err instanceof HttpError) throw err
    // Gracefully degrade if rate_limits migration has not been applied yet.
  }
}

function parseSender(from, fallbackName) {
  const raw = String(from || '').trim()
  const match = /^(.*?)\s*<([^>]+)>$/.exec(raw)
  if (match) {
    return { email: match[2].trim(), name: match[1].trim() || fallbackName }
  }
  return { email: raw, name: fallbackName }
}

async function sendLoginCode(env, email, code) {
  const subject = 'Your Padly sign-in code'
  const text = `Your Padly sign-in code is ${code}.\n\nIt expires in 10 minutes. If you did not request this, you can ignore this email.`
  const html = `<p>Your Padly sign-in code is <strong style="font-size:20px;letter-spacing:2px">${code}</strong>.</p><p>It expires in 10 minutes. If you did not request this, you can ignore this email.</p>`

  if (env.RESEND_API_KEY) {
    const response = await fetchWithTimeout('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [email],
        subject,
        text,
        html,
      }),
    })
    if (!response.ok) {
      console.error('[auth] Resend send failed', response.status)
      throw new HttpError(502, 'Could not send the sign-in email', 'email_send_failed')
    }
    return
  }

  const sender = parseSender(env.EMAIL_FROM, env.EMAIL_FROM_NAME || 'Padly')
  const response = await fetchWithTimeout('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': env.BREVO_API_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender,
      to: [{ email }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
  })
  if (!response.ok) {
    console.error('[auth] Brevo send failed', response.status)
    throw new HttpError(502, 'Could not send the sign-in email', 'email_send_failed')
  }
}

export async function handleEmailRequest(request, env) {
  assertSameOrigin(request, env)
  if (!authMethods(env).email) {
    throw new HttpError(503, 'Email sign-in is not configured', 'email_not_configured')
  }
  const body = await readJson(request, EMAIL_BODY_LIMIT)
  const email = normalizeEmail(body.email)
  if (!email) throw new HttpError(400, 'Enter a valid email address', 'invalid_email')

  const now = Date.now()
  await enforceIpRateLimit(env, 'email_req', getClientIp(request), IP_REQUEST_LIMIT, now)

  const code = generateCode()
  const codeHash = await hashCode(env, email, code)
  const expiresAt = now + EMAIL_CODE_TTL_MS
  const cooldownCutoff = now - EMAIL_RESEND_COOLDOWN_MS

  // Atomically enforce cooldown so concurrent requests cannot send duplicate emails,
  // and keep expired rows only until their resend cooldown has elapsed.
  const [, upsert] = await env.DB.batch([
    env.DB.prepare(
      'DELETE FROM email_login_codes WHERE expires_at <= ? AND sent_at <= ?'
    ).bind(now, cooldownCutoff),
    env.DB.prepare(
      `INSERT INTO email_login_codes (email, code_hash, expires_at, attempts, created_at, sent_at)
       VALUES (?, ?, ?, 0, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         code_hash = excluded.code_hash,
         expires_at = excluded.expires_at,
         attempts = 0,
         created_at = excluded.created_at,
         sent_at = excluded.sent_at
       WHERE excluded.sent_at - email_login_codes.sent_at >= ?`
    ).bind(email, codeHash, expiresAt, now, now, EMAIL_RESEND_COOLDOWN_MS),
  ])

  if (!upsert?.meta?.changes) {
    const existing = await env.DB.prepare(
      'SELECT sent_at FROM email_login_codes WHERE email = ?'
    )
      .bind(email)
      .first()
    const elapsed = existing ? now - Number(existing.sent_at || 0) : 0
    const wait = Math.max(1, Math.ceil((EMAIL_RESEND_COOLDOWN_MS - elapsed) / 1000))
    throw new HttpError(429, `Please wait ${wait}s before requesting another code`, 'rate_limited')
  }

  try {
    await sendLoginCode(env, email, code)
  } catch (err) {
    await env.DB.prepare(
      'DELETE FROM email_login_codes WHERE email = ? AND code_hash = ?'
    )
      .bind(email, codeHash)
      .run()
    throw err
  }

  return json({ ok: true, expiresIn: EMAIL_CODE_TTL_MS / 1000 })
}

export async function handleEmailVerify(request, env) {
  assertSameOrigin(request, env)
  if (!authMethods(env).email) {
    throw new HttpError(503, 'Email sign-in is not configured', 'email_not_configured')
  }
  const body = await readJson(request, EMAIL_BODY_LIMIT)
  const email = normalizeEmail(body.email)
  if (!email) throw new HttpError(400, 'Enter a valid email address', 'invalid_email')
  const code = typeof body.code === 'string' ? body.code.trim() : String(body.code || '').trim()
  if (!/^\d{6}$/.test(code)) {
    throw new HttpError(400, 'Invalid or expired code', 'invalid_code')
  }

  const now = Date.now()
  await enforceIpRateLimit(env, 'email_ver', getClientIp(request), IP_VERIFY_LIMIT, now)

  const row = await env.DB.prepare(
    'SELECT email, code_hash, expires_at, attempts FROM email_login_codes WHERE email = ?'
  )
    .bind(email)
    .first()
  if (!row || !row.code_hash) {
    throw new HttpError(400, 'Invalid or expired code', 'invalid_code')
  }
  if (Number(row.expires_at) <= now) {
    // Keep sent_at intact while invalidating the expired code so cooldown still holds.
    await env.DB.prepare(
      "UPDATE email_login_codes SET code_hash = '' WHERE email = ? AND code_hash = ?"
    )
      .bind(email, row.code_hash)
      .run()
    throw new HttpError(400, 'Login code expired. Request a new one.', 'code_expired')
  }
  if (Number(row.attempts) >= MAX_CODE_ATTEMPTS) {
    await env.DB.prepare(
      "UPDATE email_login_codes SET code_hash = '' WHERE email = ? AND code_hash = ?"
    )
      .bind(email, row.code_hash)
      .run()
    throw new HttpError(429, 'Too many attempts. Request a new code.', 'too_many_attempts')
  }

  const expected = await hashCode(env, email, code)
  // Count the attempt atomically scoped to the exact code_hash and expiry.
  const bump = await env.DB.prepare(
    `UPDATE email_login_codes
        SET attempts = attempts + 1
      WHERE email = ? AND code_hash = ? AND expires_at > ? AND attempts < ?`
  )
    .bind(email, row.code_hash, now, MAX_CODE_ATTEMPTS)
    .run()
  if (!bump?.meta?.changes) {
    await env.DB.prepare(
      "UPDATE email_login_codes SET code_hash = '' WHERE email = ? AND code_hash = ? AND attempts >= ?"
    )
      .bind(email, row.code_hash, MAX_CODE_ATTEMPTS)
      .run()
    throw new HttpError(429, 'Too many attempts. Request a new code.', 'too_many_attempts')
  }
  if (!timingSafeEqualStr(expected, row.code_hash)) {
    throw new HttpError(400, 'Invalid or expired code', 'invalid_code')
  }

  // Single use: clear code_hash (preserving sent_at for resend cooldown) and only
  // sign in the request that actually consumed the code.
  const consumed = await env.DB.prepare(
    "UPDATE email_login_codes SET code_hash = '' WHERE email = ? AND code_hash = ?"
  )
    .bind(email, row.code_hash)
    .run()
  if (!consumed?.meta?.changes) throw new HttpError(400, 'Invalid or expired code', 'invalid_code')
  const user = await findOrCreateUser(env, {
    provider: 'email',
    providerId: email,
    email,
    login: email.split('@')[0] || email,
    name: '',
    avatarUrl: '',
  })
  const token = await issueSession(env, request, user.id)
  const headers = new Headers()
  headers.append('Set-Cookie', token)
  return json({ ok: true, user }, { headers })
}
