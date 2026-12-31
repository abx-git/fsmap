import type { LayerKind, MapConfig, MapLayerConfig } from '../types'
import type { WorkspaceFs } from './workspace-fs'
import { mapJoin } from './load-map'

export type DrawTool = 'point' | 'line' | 'polygon' | null

export function defaultDatasetMetaJson(locId: string, bezeichnung?: string): string {
  const now = new Date().toISOString()
  const id = locId.trim()
  const doc = {
    schemaVersion: 1,
    locId: id,
    bezeichnung: (bezeichnung ?? id).trim() || id,
    kategorie: '',
    lastModified: now,
    notes: '',
    tags: [] as string[],
    files: [] as unknown[],
    sync: { lastSyncedAt: null, remoteEtag: null },
  }
  return `${JSON.stringify(doc, null, 2)}\n`
}

/** Nächste locId zu einem Präfix (z. B. SPL → SPL-A09). */
export function suggestLocIdForPrefix(prefix: string, existingIds: Iterable<string>): string {
  const p = prefix.trim().toUpperCase()
  if (!p) return `OBJ-${String(Date.now()).slice(-6)}`
  const re = new RegExp(`^${escapeRegExp(p)}-([A-Z]+)(\\d+)$`, 'i')
  let bestLetters = 'A'
  let bestNum = 0
  for (const raw of existingIds) {
    const id = raw.trim()
    const m = id.match(re)
    if (!m) continue
    const letters = m[1].toUpperCase()
    const num = Number.parseInt(m[2], 10)
    if (letters > bestLetters || (letters === bestLetters && num > bestNum)) {
      bestLetters = letters
      bestNum = num
    }
  }
  const nextNum = String(bestNum + 1).padStart(2, '0')
  return `${p}-${bestLetters}${nextNum}`
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function slugId(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
}

export function newLayerConfig(
  layers: MapLayerConfig[],
  options: { label: string; type: LayerKind; rbasePrefix?: string },
): MapLayerConfig {
  const base = slugId(options.label) || 'ebene'
  let id = base
  let n = 2
  while (layers.some((l) => l.id === id)) {
    id = `${base}-${n}`
    n += 1
  }
  const file = `layers/${id}.geojson`
  return {
    id,
    label: options.label.trim() || id,
    file,
    type: options.type,
    visible: true,
    rbasePrefix: options.rbasePrefix?.trim().toUpperCase() || undefined,
  }
}

async function readConfigRaw(fs: WorkspaceFs, configPath: string): Promise<Record<string, unknown>> {
  const text = await fs.readText(configPath)
  if (!text?.trim()) throw new Error(`${configPath} fehlt.`)
  const parsed = JSON.parse(text) as unknown
  if (!parsed || typeof parsed !== 'object') throw new Error('Ungültige map.config.json')
  return parsed as Record<string, unknown>
}

export async function writeMapConfigLayers(
  fs: WorkspaceFs,
  configPath: string,
  layers: MapLayerConfig[],
): Promise<void> {
  if (!fs.writeText) throw new Error('Schreibzugriff fehlt.')
  const raw = await readConfigRaw(fs, configPath)
  raw.layers = layers.map((layer) => ({
    id: layer.id,
    label: layer.label,
    file: layer.file,
    type: layer.type,
    visible: layer.visible,
    ...(layer.rbasePrefix ? { rbasePrefix: layer.rbasePrefix } : {}),
    ...(layer.styleField ? { styleField: layer.styleField } : {}),
    ...(layer.styleMap ? { styleMap: layer.styleMap } : {}),
    ...(layer.style ? { style: layer.style } : {}),
  }))
  await fs.writeText(configPath, `${JSON.stringify(raw, null, 2)}\n`)
}

export async function writeLayerGeoJson(
  fs: WorkspaceFs,
  mapDir: string,
  layerFile: string,
  collection: GeoJSON.FeatureCollection,
): Promise<void> {
  if (!fs.writeText) throw new Error('Schreibzugriff fehlt.')
  const path = mapJoin(mapDir, layerFile)
  await fs.writeText(path, `${JSON.stringify(collection, null, 2)}\n`)
}

export async function ensureEmptyLayerFile(
  fs: WorkspaceFs,
  mapDir: string,
  layerFile: string,
): Promise<void> {
  const path = mapJoin(mapDir, layerFile)
  const existing = await fs.readText(path)
  if (existing?.trim()) return
  await writeLayerGeoJson(fs, mapDir, layerFile, { type: 'FeatureCollection', features: [] })
}

export async function createRBaseDatasetFolder(
  fs: WorkspaceFs,
  locId: string,
  bezeichnung?: string,
): Promise<void> {
  if (!fs.mkdir || !fs.writeText) throw new Error('Schreibzugriff fehlt.')
  const folder = locId.trim()
  await fs.mkdir(folder)
  await fs.writeText(`${folder}/meta.json`, defaultDatasetMetaJson(folder, bezeichnung ?? folder))
}

export async function appendFeatureToLayer(
  fs: WorkspaceFs,
  config: MapConfig,
  layerId: string,
  geometry: GeoJSON.Geometry,
  existingLocIds: Iterable<string>,
): Promise<{ locId: string }> {
  const layer = config.layers.find((l) => l.id === layerId)
  if (!layer) throw new Error(`Ebene „${layerId}“ nicht gefunden.`)
  const prefix = layer.rbasePrefix ?? layer.id.toUpperCase().slice(0, 3)
  const locId = suggestLocIdForPrefix(prefix, existingLocIds)

  await createRBaseDatasetFolder(fs, locId, layer.label)

  const path = mapJoin(config.mapDir, layer.file)
  const text = await fs.readText(path)
  let collection: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }
  if (text?.trim()) {
    const parsed = JSON.parse(text) as GeoJSON.FeatureCollection
    if (parsed?.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
      collection = parsed
    }
  }
  collection.features.push({
    type: 'Feature',
    properties: { locId },
    geometry,
  })
  await writeLayerGeoJson(fs, config.mapDir, layer.file, collection)
  return { locId }
}

export async function updateFeatureGeometry(
  fs: WorkspaceFs,
  config: MapConfig,
  locId: string,
  geometry: GeoJSON.Geometry,
): Promise<void> {
  const id = locId.trim()
  if (!id) throw new Error('locId fehlt.')
  let changed = false
  for (const layer of config.layers) {
    const text = await fs.readText(mapJoin(config.mapDir, layer.file))
    if (!text?.trim()) continue
    const collection = JSON.parse(text) as GeoJSON.FeatureCollection
    if (collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) continue
    let layerChanged = false
    const features = collection.features.map((feature) => {
      const featureLoc =
        feature.properties && typeof feature.properties.locId === 'string'
          ? feature.properties.locId.trim()
          : ''
      if (featureLoc !== id) return feature
      layerChanged = true
      return { ...feature, geometry }
    })
    if (layerChanged) {
      changed = true
      await writeLayerGeoJson(fs, config.mapDir, layer.file, {
        type: 'FeatureCollection',
        features,
      })
    }
  }
  if (!changed) throw new Error(`Objekt „${id}“ in keiner Ebene gefunden.`)
}

export async function removeFeatureFromLayers(
  fs: WorkspaceFs,
  config: MapConfig,
  locId: string,
): Promise<boolean> {
  let changed = false
  for (const layer of config.layers) {
    const path = mapJoin(config.mapDir, layer.file)
    const text = await fs.readText(path)
    if (!text?.trim()) continue
    const collection = JSON.parse(text) as GeoJSON.FeatureCollection
    if (collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) continue
    const next = collection.features.filter(
      (f) => !(f.properties && String(f.properties.locId).trim() === locId),
    )
    if (next.length === collection.features.length) continue
    changed = true
    await writeLayerGeoJson(fs, config.mapDir, layer.file, {
      type: 'FeatureCollection',
      features: next,
    })
  }
  return changed
}