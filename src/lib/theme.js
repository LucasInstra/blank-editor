import { useEffect } from 'react'
import { resolveTheme } from './editorPreferences'

export const THEME_STORAGE_KEY = 'padly-theme'
export const LANGUAGE_STORAGE_KEY = 'padly-language'

export function readStoredTheme() {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  } catch {
    // ignore storage failures
  }
  return 'system'
}

export function writeStoredTheme(theme) {
  try {
    if (theme === 'light' || theme === 'dark' || theme === 'system') {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    }
  } catch {
    // ignore storage failures
  }
}

export function readStoredLanguage() {
  try {
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)
    if (raw === 'pt-BR' || raw === 'en') return raw
  } catch {
    // ignore storage failures
  }
  return 'en'
}

export function writeStoredLanguage(language) {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language === 'pt-BR' ? 'pt-BR' : 'en')
  } catch {
    // ignore storage failures
  }
}

export function applyThemeToDocument(theme) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  const prefersDark = Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  const isDark = resolveTheme(theme, prefersDark)
  document.documentElement.classList.toggle('dark', isDark)
  const meta = document.querySelector('meta[name="theme-color"]:not([media])')
  if (meta) meta.setAttribute('content', isDark ? '#18181b' : '#fbfaf8')
}

export function useStoredTheme() {
  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const apply = () => applyThemeToDocument(readStoredTheme())
    apply()
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    media?.addEventListener?.('change', apply)
    const onStorage = (e) => {
      if (e.key === THEME_STORAGE_KEY) apply()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      media?.removeEventListener?.('change', apply)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
}
