import { isApplePlatform } from '../../lib/platform.js'

/** Platform-aware tooltip: "Name (shortcut)" */
export { isApplePlatform }

export function tip(name, macShortcut, otherShortcut) {
  const shortcut = isApplePlatform() ? macShortcut : otherShortcut
  return shortcut ? `${name} (${shortcut})` : name
}
