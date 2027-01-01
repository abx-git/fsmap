import type { GeoPackage } from '@ngageoint/geopackage'

/** sql.js akzeptiert kein JavaScript-`undefined` als Bind-Parameter (nur null, string, number, …). */
export function sanitizeSqlBindParams(params: unknown): unknown {
  if (params == null) return params
  if (Array.isArray(params)) {
    return params.map((value) => (value === undefined ? null : value))
  }
  if (typeof params === 'object') {
    const source = params as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(source)) {
      const value = source[key]
      out[key] = value === undefined ? null : value
    }
    return out
  }
  return params
}

type SqlCapableAdapter = {
  insert?: (sql: string, params?: unknown) => unknown
  run?: (sql: string, params?: unknown) => unknown
  __fsmapBindGuard?: boolean
}

/**
 * Wraps sql.js adapter methods so GeoPackage never passes `undefined` to SQLite.
 * Applies once per open GeoPackage (browser sql.js only).
 */
export function installSqlJsBindGuard(gp: GeoPackage): void {
  const connection = gp.connection as { adapter?: SqlCapableAdapter }
  const adapter = connection?.adapter
  if (!adapter || adapter.__fsmapBindGuard) return

  if (typeof adapter.insert === 'function') {
    const origInsert = adapter.insert.bind(adapter)
    adapter.insert = (sql: string, params?: unknown) =>
      origInsert(sql, params === undefined ? params : sanitizeSqlBindParams(params))
  }
  if (typeof adapter.run === 'function') {
    const origRun = adapter.run.bind(adapter)
    adapter.run = (sql: string, params?: unknown) =>
      origRun(sql, params === undefined ? params : sanitizeSqlBindParams(params))
  }
  adapter.__fsmapBindGuard = true
}