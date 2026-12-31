import type { FlatMeta } from '../../types'

/** Spalten in GeoPackage-Feature-Tabellen (fsmap-Stammdaten). */
export const FSMAP_GPKG_COLUMNS = [
  'loc_id',
  'bezeichnung',
  'kategorie',
  'status',
  'kennzeichen',
  'pruefdatum',
  'notes',
] as const

export type FsmapGpkgColumn = (typeof FSMAP_GPKG_COLUMNS)[number]

export function sanitizeGpkgTableName(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/^(\d)/, '_$1')
  return cleaned || 'layer'
}

export function locIdFromProperties(properties: GeoJSON.GeoJsonProperties): string {
  if (!properties || typeof properties !== 'object') return ''
  const raw = properties as Record<string, unknown>
  const fromCamel = raw.locId
  const fromSnake = raw.loc_id
  const candidate =
    (typeof fromCamel === 'string' && fromCamel.trim()) ||
    (typeof fromSnake === 'string' && fromSnake.trim()) ||
    ''
  return candidate
}

export function metaFromFeatureProperties(
  properties: GeoJSON.GeoJsonProperties,
  locId: string,
): FlatMeta {
  const src =
    properties && typeof properties === 'object'
      ? (properties as Record<string, unknown>)
      : {}
  const meta: FlatMeta = { locId }
  for (const key of FSMAP_GPKG_COLUMNS) {
    if (key === 'loc_id') continue
    const value = src[key] ?? src[key === 'bezeichnung' ? 'bezeichnung' : key]
    if (value === null || value === undefined) continue
    if (value !== undefined && value !== null) {
      ;(meta as Record<string, string>)[key] = String(value)
    }
  }
  return meta
}

export function propertiesForGpkgInsert(
  locId: string,
  partial?: Partial<FlatMeta>,
): Record<string, string> {
  const id = locId.trim()
  return {
    loc_id: id,
    bezeichnung: String(partial?.bezeichnung ?? id).trim() || id,
    kategorie: String(partial?.kategorie ?? '').trim(),
    status: String(partial?.status ?? '').trim(),
    kennzeichen: String(partial?.kennzeichen ?? '').trim(),
    pruefdatum: String(partial?.pruefdatum ?? '').trim(),
    notes: String(partial?.notes ?? '').trim(),
  }
}

export function featureWithLocIdAlias(feature: GeoJSON.Feature): GeoJSON.Feature {
  const props =
    feature.properties && typeof feature.properties === 'object'
      ? { ...feature.properties }
      : {}
  const locId = locIdFromProperties(props)
  if (locId) props.locId = locId
  return { ...feature, properties: props }
}