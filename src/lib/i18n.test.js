import { describe, expect, it } from 'vitest'
import { LANGUAGES, normalizeLanguage, translate } from './i18n.js'

describe('i18n', () => {
  it('normalizes language ids', () => {
    expect(normalizeLanguage('pt-BR')).toBe('pt-BR')
    expect(normalizeLanguage('en')).toBe('en')
    expect(normalizeLanguage('fr')).toBe('en')
    expect(normalizeLanguage(undefined)).toBe('en')
  })

  it('translates UI strings and interpolates values', () => {
    expect(translate('en', 'welcome.start')).toBe('Start writing')
    expect(translate('pt-BR', 'welcome.start')).toBe('Começar a escrever')
    expect(translate('pt-BR', 'account.codeSent', { email: 'a@b.com' })).toBe(
      'Código enviado para a@b.com. Expira em 10 minutos.'
    )
    expect(translate('en', 'missing.key')).toBe('missing.key')
  })

  it('offers English and Brazilian Portuguese', () => {
    expect(LANGUAGES.map((item) => item.id)).toEqual(['en', 'pt-BR'])
  })
})
