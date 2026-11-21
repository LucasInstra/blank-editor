export function isApplePlatform() {
  if (typeof navigator === 'undefined') return false
  return /Mac|iPhone|iPod|iPad/.test(navigator.platform) || navigator.userAgent.includes('Mac')
}

export function shortcutLabel(keys) {
  return isApplePlatform() ? keys.mac.join('') : keys.pc.join('+')
}
