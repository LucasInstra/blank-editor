export function isApplePlatform() {
  if (typeof navigator === 'undefined') return false
  const platform = navigator.userAgentData?.platform || navigator.platform || ''
  const ua = navigator.userAgent || ''
  return /Mac|iPhone|iPod|iPad|macOS/i.test(platform) || /Mac/i.test(ua)
}

export function shortcutLabel(keys) {
  if (!keys) return ''
  return isApplePlatform() ? (keys.mac || []).join('') : (keys.pc || []).join('+')
}
