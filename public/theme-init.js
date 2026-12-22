(() => {
  try {
    const theme = window.localStorage.getItem('padly-theme')
    const prefersDark =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    const isDark = theme === 'dark' || ((!theme || theme === 'system') && prefersDark)
    document.documentElement.classList.toggle('dark', isDark)
    const lang = window.localStorage.getItem('padly-language')
    if (lang === 'pt-BR' || lang === 'en') document.documentElement.lang = lang
  } catch {
    // ignore storage errors
  }
})()
