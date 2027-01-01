const SQLITE_MAGIC = 'SQLite format 3'

export function looksLikeSqliteDatabase(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 16) return false
  const head = new TextDecoder().decode(bytes.subarray(0, 15))
  return head === SQLITE_MAGIC
}

/** Cheap check that OGC core metadata is present (name appears in the catalog page). */
export function looksLikeGeoPackage(bytes: Uint8Array): boolean {
  if (!looksLikeSqliteDatabase(bytes)) return false
  const scanLen = Math.min(bytes.byteLength, 256 * 1024)
  const text = new TextDecoder('latin1').decode(bytes.subarray(0, scanLen))
  return text.includes('gpkg_geometry_columns')
}

export function copyBytes(bytes: Uint8Array): Uint8Array {
  return new Uint8Array(bytes)
}