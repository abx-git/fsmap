const EMPTY_GPKG_URL = `${import.meta.env.BASE_URL}fsmap-empty.gpkg`

let cachedTemplate: Uint8Array | null = null

export async function loadEmptyGeoPackageTemplateBytes(): Promise<Uint8Array> {
  if (cachedTemplate?.byteLength) return cachedTemplate
  const res = await fetch(EMPTY_GPKG_URL)
  if (!res.ok) {
    throw new Error('GeoPackage-Vorlage fehlt (fsmap-empty.gpkg). Seite neu laden.')
  }
  cachedTemplate = new Uint8Array(await res.arrayBuffer())
  return cachedTemplate
}

export function clearEmptyGeoPackageTemplateCache(): void {
  cachedTemplate = null
}