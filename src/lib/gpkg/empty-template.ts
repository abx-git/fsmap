import templateBundledUrl from '../../assets/fsmap-empty.gpkg?url'
import { copyBytes, looksLikeGeoPackage, looksLikeSqliteDatabase } from './gpkg-bytes'

const EMPTY_GPKG_PUBLIC_URL = `${import.meta.env.BASE_URL}fsmap-empty.gpkg`

let cachedTemplate: Uint8Array | null = null

async function fetchTemplateFrom(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { cache: 'force-cache' })
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} für ${url}`)
  }
  const bytes = new Uint8Array(await res.arrayBuffer())
  if (!looksLikeSqliteDatabase(bytes) || !looksLikeGeoPackage(bytes)) {
    throw new Error(`Antwort unter ${url} ist keine GeoPackage-Vorlage.`)
  }
  return bytes
}

export async function loadEmptyGeoPackageTemplateBytes(): Promise<Uint8Array> {
  if (cachedTemplate?.byteLength && looksLikeGeoPackage(cachedTemplate)) {
    return copyBytes(cachedTemplate)
  }
  const candidates = [templateBundledUrl, EMPTY_GPKG_PUBLIC_URL]
  let lastError: Error | null = null
  for (const url of candidates) {
    try {
      const bytes = await fetchTemplateFrom(url)
      cachedTemplate = bytes
      return copyBytes(bytes)
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err))
    }
  }
  throw new Error(
    lastError?.message ??
      'GeoPackage-Vorlage (fsmap-empty.gpkg) fehlt — Seite hart neu laden.',
  )
}

/** Bytes safe to pass into sql.js / GeoPackageAPI.open (never shares live cache). */
export async function loadEmptyGeoPackageTemplateForOpen(): Promise<Uint8Array> {
  const bytes = await loadEmptyGeoPackageTemplateBytes()
  return copyBytes(bytes)
}

export function clearEmptyGeoPackageTemplateCache(): void {
  cachedTemplate = null
}