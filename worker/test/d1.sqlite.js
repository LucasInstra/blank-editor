import { DatabaseSync } from 'node:sqlite'

/**
 * Minimal D1-compatible adapter backed by Node's built-in SQLite, used only in
 * tests so Worker routes run against real SQL semantics (no Cloudflare needed).
 */
export function createSqliteD1() {
  const db = new DatabaseSync(':memory:')

  function makeStatement(sql, args = []) {
    return {
      __runSync() {
        const info = db.prepare(sql).run(...args)
        return {
          success: true,
          meta: {
            changes: Number(info.changes),
            last_row_id: Number(info.lastInsertRowid),
          },
        }
      },
      bind(...next) {
        return makeStatement(sql, next)
      },
      async first(column) {
        const row = db.prepare(sql).get(...args)
        if (!row) return null
        const plain = { ...row }
        return column ? (plain[column] ?? null) : plain
      },
      async all() {
        const results = db
          .prepare(sql)
          .all(...args)
          .map((row) => ({ ...row }))
        return { success: true, results, meta: {} }
      },
      async run() {
        return this.__runSync()
      },
    }
  }

  return {
    prepare(sql) {
      return makeStatement(sql)
    },
    async batch(statements) {
      db.exec('BEGIN')
      try {
        const results = statements.map((statement) => statement.__runSync())
        db.exec('COMMIT')
        return results
      } catch (err) {
        try {
          db.exec('ROLLBACK')
        } catch {
          // ignore rollback failure
        }
        throw err
      }
    },
    async exec(sql) {
      db.exec(sql)
    },
    raw: db,
    close() {
      db.close()
    },
  }
}
