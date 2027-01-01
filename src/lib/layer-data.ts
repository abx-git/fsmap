import type { CrsName, FlatMeta, LoadedLayer, MapConfig, MapLayerConfig } from '../types'
import { layerCrs } from './layer-crs'
import type { WorkspaceFs } from './workspace-fs'
import { parseMapConfig, serializeMapConfig } from './map-config'
import { DEFAULT_GPKG_FILE } from './gpkg/fsmap-gpkg'
import {
  layerGpkgTable,
  readWorkspaceGeoPackage,
  writeWorkspaceGeoPackage,
} from './gpkg/gpkg-access'
import {
  deleteFeaturesByLocId,
  ensureFeatureTable,
  insertFeature,
  readFeatureCollection,
  updateFeatureGeometryInTable,
  updateFeatureMetadataInTable,
} from './gpkg/fsmap-gpkg'
import { bindableString, locIdFromProperties, metaFromFeatureProperties } from './gpkg/fsmap-meta'
import { isPolygonGeometry, offsetGeometryForDuplicate } from './geometry-ops'

export type DrawTool = 'point' | 'line' | 'polygon' | null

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

function layerIdPrefix(layer: MapLayerConfig): string | undefined {
  return layer.idPrefix?.trim() || undefined
}

function defaultIdPrefix(layerId: string, tableName: string): string {
  const fromTable = tableName.replace(/_/g, '').toUpperCase()
  if (fromTable.length >= 2) return fromTable.slice(0, 3)
  const fromId = layerId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
  return (fromId.slice(0, 3) || 'OBJ').toUpperCase()
}

export function newLayerConfig(
  layers: MapLayerConfig[],
  projectDefaultCrs: CrsName,
  options: { label: string; idPrefix?: string; crs?: CrsName },
): MapLayerConfig {
  const base = slugId(options.label) || 'ebene'
  let id = base
  let n = 2
  while (layers.some((l) => l.id === id)) {
    id = `${base}-${n}`
    n += 1
  }
  const table = id.replace(/[^a-zA-Z0-9_]/g, '_')
  const prefix = options.idPrefix?.trim() || defaultIdPrefix(id, table)
  const crs = options.crs ?? projectDefaultCrs
  return {
    id,
    label: options.label.trim() || id,
    file: DEFAULT_GPKG_FILE,
    table,
    type: 'mixed',
    visible: true,
    crs,
    idPrefix: prefix.toUpperCase(),
  }
}

export async function writeMapConfigLayers(
  fs: WorkspaceFs,
  configPath: string,
  layers: MapLayerConfig[],
): Promise<void> {
  if (!fs.writeText) throw new Error('Schreibzugriff fehlt.')
  const text = await fs.readText(configPath)
  const config = text?.trim()
    ? parseMapConfig(JSON.parse(text) as unknown)
    : parseMapConfig({
        version: 2,
        title: fs.name,
        crs: 'EPSG3857',
        basemap: 'osm',
        localTiles: false,
        layers: [],
      })
  config.layers = layers
  await fs.writeText(configPath, serializeMapConfig(config))
}

export async function ensureEmptyLayerTable(
  fs: WorkspaceFs,
  config: MapConfig,
  layer: MapLayerConfig,
): Promise<void> {
  const gp = await readWorkspaceGeoPackage(fs, config)
  try {
    await ensureFeatureTable(gp, layerGpkgTable(layer), layer.type, layerCrs(layer, config.crs))
    await writeWorkspaceGeoPackage(fs, gp)
  } finally {
    gp.close()
  }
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
  const prefix = layerIdPrefix(layer) ?? layer.id.toUpperCase().slice(0, 3)
  const locId = suggestLocIdForPrefix(prefix, existingLocIds)

  const gp = await readWorkspaceGeoPackage(fs, config)
  try {
    const table = layerGpkgTable(layer)
    await insertFeature(gp, table, layer.type, layerCrs(layer, config.crs), locId, geometry, {
      bezeichnung: locId,
    })
    await writeWorkspaceGeoPackage(fs, gp)
  } finally {
    gp.close()
  }
  return { locId }
}

export async function duplicatePolygonFeature(
  fs: WorkspaceFs,
  config: MapConfig,
  locId: string,
  existingLocIds: Iterable<string>,
): Promise<{ locId: string; layerId: string }> {
  const sourceId = locId.trim()
  if (!sourceId) throw new Error('locId fehlt.')

  const gp = await readWorkspaceGeoPackage(fs, config)
  try {
    for (const layer of config.layers) {
      const table = layerGpkgTable(layer)
      const collection = readFeatureCollection(gp, table)
      const feature = collection.features.find(
        (item) => locIdFromProperties(item.properties) === sourceId,
      )
      if (!feature?.geometry) continue
      if (!isPolygonGeometry(feature.geometry)) {
        throw new Error('Nur Flächen können dupliziert werden.')
      }
      const prefix = layerIdPrefix(layer) ?? layer.id.toUpperCase().slice(0, 3)
      const nextId = suggestLocIdForPrefix(prefix, existingLocIds)
      const meta = metaFromFeatureProperties(feature.properties, sourceId)
      const bezeichnung = meta.bezeichnung
        ? `${String(meta.bezeichnung)} (Kopie)`
        : `${nextId}`
      await insertFeature(
        gp,
        table,
        layer.type,
        layerCrs(layer, config.crs),
        nextId,
        offsetGeometryForDuplicate(feature.geometry),
        {
          bezeichnung,
          kategorie: meta.kategorie != null ? String(meta.kategorie) : '',
          status: meta.status != null ? String(meta.status) : '',
          kennzeichen: meta.kennzeichen != null ? String(meta.kennzeichen) : '',
          pruefdatum: meta.pruefdatum != null ? String(meta.pruefdatum) : '',
          notes: meta.notes != null ? String(meta.notes) : '',
        },
      )
      await writeWorkspaceGeoPackage(fs, gp)
      return { locId: nextId, layerId: layer.id }
    }
  } finally {
    gp.close()
  }
  throw new Error(`Objekt „${sourceId}“ in keiner Ebene gefunden.`)
}

/** Hält die geladene GeoJSON-Geometrie mit der gerade gespeicherten Form gleich. */
export function replaceFeatureGeometry(
  layers: LoadedLayer[],
  locId: string,
  geometry: GeoJSON.Geometry,
): LoadedLayer[] {
  const id = locId.trim()
  return layers.map((layer) => ({
    ...layer,
    geojson: {
      ...layer.geojson,
      features: layer.geojson.features.map((feature) =>
        locIdFromProperties(feature.properties) === id ? { ...feature, geometry } : feature,
      ),
    },
  }))
}

export async function updateFeatureGeometry(
  fs: WorkspaceFs,
  config: MapConfig,
  locId: string,
  geometry: GeoJSON.Geometry,
): Promise<void> {
  const id = locId.trim()
  if (!id) throw new Error('locId fehlt.')
  const gp = await readWorkspaceGeoPackage(fs, config)
  try {
    let changed = false
    for (const layer of config.layers) {
      const table = layerGpkgTable(layer)
      if (updateFeatureGeometryInTable(gp, table, id, geometry)) changed = true
    }
    if (!changed) throw new Error(`Objekt „${id}“ in keiner Ebene gefunden.`)
    await writeWorkspaceGeoPackage(fs, gp)
  } finally {
    gp.close()
  }
}

export async function updateFeatureMetadata(
  fs: WorkspaceFs,
  config: MapConfig,
  locId: string,
  fields: Partial<FlatMeta>,
): Promise<void> {
  const id = locId.trim()
  if (!id) throw new Error('locId fehlt.')
  const payload = {
    bezeichnung: bindableString(fields.bezeichnung),
    kategorie: bindableString(fields.kategorie),
    status: bindableString(fields.status),
    kennzeichen: bindableString(fields.kennzeichen),
    pruefdatum: bindableString(fields.pruefdatum),
    notes: bindableString(fields.notes),
  }
  const gp = await readWorkspaceGeoPackage(fs, config)
  try {
    let changed = false
    for (const layer of config.layers) {
      if (updateFeatureMetadataInTable(gp, layerGpkgTable(layer), id, payload)) changed = true
    }
    if (!changed) throw new Error(`Objekt „${id}“ in keiner Ebene gefunden.`)
    await writeWorkspaceGeoPackage(fs, gp)
  } finally {
    gp.close()
  }
}

export async function removeFeatureFromLayers(
  fs: WorkspaceFs,
  config: MapConfig,
  locId: string,
): Promise<boolean> {
  const gp = await readWorkspaceGeoPackage(fs, config)
  try {
    let changed = false
    for (const layer of config.layers) {
      if (deleteFeaturesByLocId(gp, layerGpkgTable(layer), locId)) changed = true
    }
    if (changed) await writeWorkspaceGeoPackage(fs, gp)
    return changed
  } finally {
    gp.close()
  }
}
