import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { LANGUAGES, STRINGS, normalizeLanguage, translate } from './i18n.js'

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

  it('has every English key in pt-BR', () => {
    const missing = Object.keys(STRINGS.en).filter((key) => !(key in STRINGS['pt-BR']))
    expect(missing).toEqual([])
  })

  it('defines every key used with t(...) in source', () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
    const undefinedKeys = []
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (/\.jsx?$/.test(entry.name) && !/\.test\./.test(entry.name)) {
          const source = fs.readFileSync(full, 'utf8')
          for (const m of source.matchAll(/\bt\(\s*['"]([\w.]+)['"]/g)) {
            if (!(m[1] in STRINGS.en)) undefinedKeys.push(m[1] + ' in ' + entry.name)
          }
        }
      }
    }
    walk(root)
    expect(undefinedKeys).toEqual([])
  })
})
