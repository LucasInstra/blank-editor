/**
 * Resolve the displayed profile for a signed-in cloud account. A user-edited
 * override in this browser wins; otherwise use the name/avatar from the
 * sign-in provider (GitHub or Google).
 */
export function resolveAccountProfile(accountUser, accountProfiles = {}) {
  if (!accountUser) return null
  const override = accountProfiles?.[accountUser.id] || null
  const overrideName = typeof override?.name === 'string' ? override.name.trim() : ''
  const name = overrideName || accountUser.name?.trim() || accountUser.login || ''
  const avatar = override && override.avatar !== undefined ? override.avatar : accountUser.avatarUrl || null
  return { name, avatar }
}
