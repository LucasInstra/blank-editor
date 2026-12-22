/**
 * Resolve the displayed profile for a signed-in cloud account. A user-edited
 * override in this browser wins; otherwise use the name/avatar from the
 * sign-in provider (GitHub or Google).
 */
export function resolveAccountProfile(accountUser, accountProfiles = {}) {
  if (!accountUser) return null
  const override =
    accountProfiles && Object.hasOwn(accountProfiles, accountUser.id)
      ? accountProfiles[accountUser.id]
      : null
  const overrideName = typeof override?.name === 'string' ? override.name.trim() : ''
  const userName = typeof accountUser.name === 'string' ? accountUser.name.trim() : ''
  const name = overrideName || userName || accountUser.login || ''
  const rawAvatar =
    override && override.avatar !== undefined ? override.avatar : accountUser.avatarUrl || null
  const avatar = typeof rawAvatar === 'string' && rawAvatar.trim() ? rawAvatar : null
  return { name, avatar }
}
