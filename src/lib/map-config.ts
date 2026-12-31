import type {
  BasemapId,
  CrsName,
  LayerKind,
  MapConfig,
  MapLayerConfig,
  PlanImageConfig,
  StyleRule,
} from '../types'
import { defaultBasemapForCrs, usesLegacyLocalTilesOnly } from './basemaps'

const DEFAULT_MAP_DIR = '_map'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function parseCrs(value: unknown): CrsName {
  const raw = asString(value, 'EPSG3857').trim()
  if (raw.toLowerCase() === 'simple') return 'Simple'
  return 'EPSG3857'
}

function parseBasemapId(value: unknown): BasemapId | null {
  const raw = asString(value).trim()
  if (
    raw === 'none' ||
    raw === 'osm' ||
    raw === 'cartoLight' ||
    raw === 'cartoDark' ||
    raw === 'opentopomap' ||
    raw === 'esriImagery' ||
    raw === 'esriStreet' ||
    raw === 'localTiles' ||
    raw === 'planImage'
  ) {
    return raw
  }
  return null
}

function parseLayerKind(value: unknown): LayerKind {
  const raw = asString(value, 'polygon')
  if (raw === 'point' || raw === 'line' || raw === 'polygon' || raw === 'multipolygon') return raw
  return 'polygon'
}

function parseStyleRule(value: unknown): StyleRule | undefined {
  if (!isRecord(value)) return undefined
  const rule: StyleRule = {}
  if (typeof value.color === 'string') rule.color = value.color
  if (typeof value.fillColor === 'string') rule.fillColor = value.fillColor
  if (typeof value.fillOpacity === 'number') rule.fillOpacity = value.fillOpacity
  if (typeof value.weight === 'number') rule.weight = value.weight
  if (typeof value.opacity === 'number') rule.opacity = value.opacity
  if (typeof value.radius === 'number') rule.radius = value.radius
  return rule
}

function parseStyleMap(value: unknown): Record<string, StyleRule> | undefined {
  if (!isRecord(value)) return undefined
  const out: Record<string, StyleRule> = {}
  for (const [key, rule] of Object.entries(value)) {
    const parsed = parseStyleRule(rule)
    if (parsed) out[key] = parsed
  }
  return Object.keys(out).length ? out : undefined
}

function parsePlanImageBounds(
  value: unknown,
): [[number, number], [number, number]] | undefined {
  if (!Array.isArray(value) || value.length < 2) return undefined
  const a = value[0]
  const b = value[1]
  if (
    !Array.isArray(a) ||
    !Array.isArray(b) ||
    a.length < 2 ||
    b.length < 2 ||
    typeof a[0] !== 'number' ||
    typeof a[1] !== 'number' ||
    typeof b[0] !== 'number' ||
    typeof b[1] !== 'number'
  ) {
    return undefined
  }
  return [
    [a[0], a[1]],
    [b[0], b[1]],
  ]
}

function parsePlanImage(value: unknown): PlanImageConfig | undefined {
  if (!isRecord(value)) return undefined
  const file = asString(value.file).trim()
  if (!file) return undefined
  const bounds = parsePlanImageBounds(value.bounds)
  return bounds ? { file, bounds } : { file }
}

function parseLayer(value: unknown, index: number): MapLayerConfig | null {
  if (!isRecord(value)) return null
  const id = asString(value.id).trim() || `layer-${index + 1}`
  const file = asString(value.file).trim() || 'data.gpkg'
  const table = asString(value.table).trim() || undefined
  const idPrefix =
    asString(value.idPrefix).trim() || asString(value.rbasePrefix).trim() || undefined
  return {
    id,
    label: asString(value.label, id),
    file,
    ...(table ? { table } : {}),
    type: parseLayerKind(value.type),
    visible: asBoolean(value.visible, true),
    ...(idPrefix ? { idPrefix, rbasePrefix: idPrefix } : {}),
    styleField: asString(value.styleField).trim() || undefined,
    styleMap: parseStyleMap(value.styleMap),
    style: parseStyleRule(value.style),
  }
}

export function defaultMapDir(): string {
  const fromEnv =
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_MAP_DIR?.trim() : undefined
  return fromEnv || DEFAULT_MAP_DIR
}

export function parseMapConfig(raw: unknown, mapDir = defaultMapDir()): MapConfig {
  if (!isRecord(raw)) {
    throw new Error('map.config.json ist kein Objekt.')
  }
  const version = asNumber(raw.version, 0)
  if (version !== 1) {
    throw new Error(`map.config.json: Version ${version || '?'} wird nicht unterstützt.`)
  }
  const centerRaw = raw.center
  const center: [number, number] =
    Array.isArray(centerRaw) &&
    centerRaw.length >= 2 &&
    typeof centerRaw[0] === 'number' &&
    typeof centerRaw[1] === 'number'
      ? [centerRaw[0], centerRaw[1]]
      : [53.6, 10.0]

  const layers: MapLayerConfig[] = []
  if (Array.isArray(raw.layers)) {
    raw.layers.forEach((layer, index) => {
      const parsed = parseLayer(layer, index)
      if (parsed) layers.push(parsed)
    })
  }

  const maxNativeZoom = asNumber(raw.maxNativeZoom, 22)
  const maxZoom = Math.max(asNumber(raw.maxZoom, 25), maxNativeZoom)
  const crs = parseCrs(raw.crs)

  let basemap: BasemapId
  let localTiles: boolean
  if (usesLegacyLocalTilesOnly(raw)) {
    basemap = defaultBasemapForCrs(crs)
    localTiles = false
  } else {
    basemap = parseBasemapId(raw.basemap) ?? defaultBasemapForCrs(crs)
    localTiles = asBoolean(raw.localTiles, false)
    if (basemap === 'localTiles') localTiles = true
  }

  const planImage = parsePlanImage(raw.planImage)
  if (basemap === 'planImage' && crs !== 'Simple') {
    basemap = defaultBasemapForCrs(crs)
  }

  const geopackage = asString(raw.geopackage).trim() || 'data.gpkg'

  return {
    version,
    title: asString(raw.title, 'Lageplan'),
    geopackage,
    crs,
    center,
    initialZoom: asNumber(raw.initialZoom, 18),
    minZoom: asNumber(raw.minZoom, 16),
    maxNativeZoom,
    maxZoom,
    tileFormat: asString(raw.tileFormat, 'png').replace(/^\./, '') || 'png',
    mapDir: asString(raw.mapDir, mapDir) || mapDir,
    basemap,
    localTiles,
    planImage,
    layers,
  }
}

export function parseFsmapRootConfig(raw: unknown): { mapDir?: string } {
  if (!isRecord(raw)) return {}
  const mapDir = asString(raw.mapDir).trim()
  return mapDir ? { mapDir } : {}
}
