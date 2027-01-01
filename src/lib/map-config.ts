import type {
  BasemapId,
  CrsName,
  LayerKind,
  MapConfig,
  MapLayerConfig,
  StyleRule,
} from '../types'
import { defaultBasemapForCrs } from './basemaps'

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
    raw === 'esriStreet'
  ) {
    return raw
  }
  return null
}

function parseLayerKind(value: unknown): LayerKind {
  const raw = asString(value, 'mixed')
  if (
    raw === 'mixed' ||
    raw === 'point' ||
    raw === 'line' ||
    raw === 'polygon' ||
    raw === 'multipolygon'
  ) {
    return raw
  }
  return 'mixed'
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

function parseLayer(value: unknown, index: number): MapLayerConfig | null {
  if (!isRecord(value)) return null
  const id = asString(value.id).trim() || `layer-${index + 1}`
  const table =
    asString(value.table).trim() ||
    asString(value.id).trim().replace(/[^a-zA-Z0-9_]/g, '_') ||
    id.replace(/[^a-zA-Z0-9_]/g, '_')
  const idPrefix =
    asString(value.idPrefix).trim() || asString(value.rbasePrefix).trim() || undefined
  const crsRaw = asString(value.crs).trim()
  const layerCrs = crsRaw ? parseCrs(value.crs) : undefined
  return {
    id,
    label: asString(value.label, id),
    file: '',
    table,
    type: parseLayerKind(value.type),
    visible: asBoolean(value.visible, true),
    ...(layerCrs ? { crs: layerCrs } : {}),
    ...(idPrefix ? { idPrefix } : {}),
    styleField: asString(value.styleField).trim() || undefined,
    styleMap: parseStyleMap(value.styleMap),
    style: parseStyleRule(value.style),
  }
}

export function parseMapConfig(raw: unknown): MapConfig {
  if (!isRecord(raw)) {
    throw new Error('.fsmap.json ist kein Objekt.')
  }
  const version = asNumber(raw.version, 0)
  if (version !== 2) {
    throw new Error(`Konfiguration Version ${version || '?'} — nur Version 2 wird unterstützt.`)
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
  const basemap = parseBasemapId(raw.basemap) ?? defaultBasemapForCrs(crs)
  const localTiles = asBoolean(raw.localTiles, false)
  const tilesDir = asString(raw.tilesDir).trim() || 'tiles'

  return {
    version: 2,
    title: asString(raw.title, 'Lageplan'),
    crs,
    center,
    initialZoom: asNumber(raw.initialZoom, 18),
    minZoom: asNumber(raw.minZoom, 16),
    maxNativeZoom,
    maxZoom,
    tileFormat: asString(raw.tileFormat, 'png').replace(/^\./, '') || 'png',
    basemap,
    localTiles,
    tilesDir,
    layers,
  }
}

export function serializeMapConfig(config: MapConfig): string {
  const doc = {
    version: 2,
    title: config.title,
    crs: config.crs,
    basemap: config.basemap,
    localTiles: config.localTiles,
    ...(config.localTiles ? { tilesDir: config.tilesDir || 'tiles' } : {}),
    center: config.center,
    initialZoom: config.initialZoom,
    minZoom: config.minZoom,
    maxNativeZoom: config.maxNativeZoom,
    maxZoom: config.maxZoom,
    tileFormat: config.tileFormat,
    layers: config.layers.map((layer) => ({
      id: layer.id,
      label: layer.label,
      table: layer.table || layer.id,
      type: layer.type,
      visible: layer.visible,
      ...(layer.crs ? { crs: layer.crs } : {}),
      ...(layer.idPrefix ? { idPrefix: layer.idPrefix } : {}),
      ...(layer.styleField ? { styleField: layer.styleField } : {}),
      ...(layer.styleMap ? { styleMap: layer.styleMap } : {}),
      ...(layer.style ? { style: layer.style } : {}),
    })),
  }
  return `${JSON.stringify(doc, null, 2)}\n`
}