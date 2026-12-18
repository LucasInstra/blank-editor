import {
  HttpError,
  assertSameOrigin,
  json,
  readJson,
  sha256Hex,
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

function generateCode() {
  const bytes = new Uint8Array(4)
  crypto.getRandomValues(bytes)
  const value =
    ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0
  return String(100000 + (value % 900000))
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
    const response = await fetch('https://api.resend.com/emails', {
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
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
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
  const existing = await env.DB.prepare(
    'SELECT sent_at FROM email_login_codes WHERE email = ?'
  )
    .bind(email)
    .first()
  if (existing && now - Number(existing.sent_at || 0) < EMAIL_RESEND_COOLDOWN_MS) {
    const wait = Math.ceil((EMAIL_RESEND_COOLDOWN_MS - (now - Number(existing.sent_at))) / 1000)
    throw new HttpError(429, `Please wait ${wait}s before requesting another code`, 'rate_limited')
  }

  const code = generateCode()
  const codeHash = await sha256Hex(`${email}:${code}`)
  const expiresAt = now + EMAIL_CODE_TTL_MS
  await env.DB.batch([
    env.DB.prepare('DELETE FROM email_login_codes WHERE expires_at <= ?').bind(now),
    env.DB.prepare(
      `INSERT INTO email_login_codes (email, code_hash, expires_at, attempts, created_at, sent_at)
       VALUES (?, ?, ?, 0, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         code_hash = excluded.code_hash,
         expires_at = excluded.expires_at,
         attempts = 0,
         created_at = excluded.created_at,
         sent_at = excluded.sent_at`
    ).bind(email, codeHash, expiresAt, now, now),
  ])

  try {
    await sendLoginCode(env, email, code)
  } catch (err) {
    await env.DB.prepare('DELETE FROM email_login_codes WHERE email = ?').bind(email).run()
    throw err
  }

  return json({ ok: true, expiresIn: EMAIL_CODE_TTL_MS / 1000 })
}

export async function handleEmailVerify(request, env) {
  assertSameOrigin(request, env)
  const body = await readJson(request, EMAIL_BODY_LIMIT)
  const email = normalizeEmail(body.email)
  if (!email) throw new HttpError(400, 'Enter a valid email address', 'invalid_email')
  const code = typeof body.code === 'string' ? body.code.trim() : String(body.code || '').trim()
  if (!/^\d{6}$/.test(code)) {
    throw new HttpError(400, 'Incorrect code. Try again.', 'invalid_code')
  }

  const now = Date.now()
  const row = await env.DB.prepare(
    'SELECT email, code_hash, expires_at, attempts FROM email_login_codes WHERE email = ?'
  )
    .bind(email)
    .first()
  if (!row) throw new HttpError(400, 'Invalid or expired code', 'invalid_code')
  if (Number(row.expires_at) <= now) {
    await env.DB.prepare('DELETE FROM email_login_codes WHERE email = ?').bind(email).run()
    throw new HttpError(400, 'Login code expired. Request a new one.', 'code_expired')
  }
  if (Number(row.attempts) >= MAX_CODE_ATTEMPTS) {
    await env.DB.prepare('DELETE FROM email_login_codes WHERE email = ?').bind(email).run()
    throw new HttpError(429, 'Too many attempts. Request a new code.', 'too_many_attempts')
  }

  const expected = await sha256Hex(`${email}:${code}`)
  // Count the attempt atomically before comparing, so concurrent guesses cannot
  // all slip past the attempt limit by reading the same stale counter.
  const bump = await env.DB.prepare(
    'UPDATE email_login_codes SET attempts = attempts + 1 WHERE email = ? AND attempts < ?'
  )
    .bind(email, MAX_CODE_ATTEMPTS)
    .run()
  if (!bump?.meta?.changes) {
    await env.DB.prepare('DELETE FROM email_login_codes WHERE email = ?').bind(email).run()
    throw new HttpError(429, 'Too many attempts. Request a new code.', 'too_many_attempts')
  }
  if (expected !== row.code_hash) {
    throw new HttpError(400, 'Incorrect code. Try again.', 'invalid_code')
  }

  // Single use: only the request that actually deletes the row may sign in.
  const consumed = await env.DB.prepare(
    'DELETE FROM email_login_codes WHERE email = ? AND code_hash = ?'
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
