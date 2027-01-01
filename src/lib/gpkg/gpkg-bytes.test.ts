import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { looksLikeGeoPackage, looksLikeSqliteDatabase } from './gpkg-bytes'

describe('gpkg-bytes', () => {
  it('recognizes shipped empty template', () => {
    const file = path.join(process.cwd(), 'public', 'fsmap-empty.gpkg')
    const bytes = new Uint8Array(readFileSync(file))
    expect(looksLikeSqliteDatabase(bytes)).toBe(true)
    expect(looksLikeGeoPackage(bytes)).toBe(true)
  })

  it('rejects non-sqlite payload', () => {
    const html = new TextEncoder().encode('<!doctype html>')
    expect(looksLikeGeoPackage(html)).toBe(false)
  })
})