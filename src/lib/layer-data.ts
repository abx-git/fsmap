import type { FlatMeta, LayerKind, MapConfig, MapLayerConfig } from '../types'
import type { WorkspaceFs } from './workspace-fs'
import { mapJoin } from './load-map'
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
  updateFeatureGeometryInTable,
  updateFeatureMetadataInTable,
} from './gpkg/fsmap-gpkg'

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

export function newLayerConfig(
  layers: MapLayerConfig[],
  options: { label: string; type: LayerKind; idPrefix?: string },
): MapLayerConfig {
  const base = slugId(options.label) || 'ebene'
  let id = base
  let n = 2
  while (layers.some((l) => l.id === id)) {
    id = `${base}-${n}`
    n += 1
  }
  const prefix = options.idPrefix?.trim()
  return {
    id,
    label: options.label.trim() || id,
    file: DEFAULT_GPKG_FILE,
    table: id.replace(/[^a-zA-Z0-9_]/g, '_'),
    type: options.type,
    visible: true,
    ...(prefix ? { idPrefix: prefix.toUpperCase() } : {}),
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
  geopackage?: string,
): Promise<void> {
  if (!fs.writeText) throw new Error('Schreibzugriff fehlt.')
  const raw = await readConfigRaw(fs, configPath)
  raw.geopackage = geopackage?.trim() || DEFAULT_GPKG_FILE
  raw.layers = layers.map((layer) => ({
    id: layer.id,
    label: layer.label,
    file: layer.file.trim() || DEFAULT_GPKG_FILE,
    ...(layer.table ? { table: layer.table } : {}),
    type: layer.type,
    visible: layer.visible,
    ...(layerIdPrefix(layer) ? { idPrefix: layerIdPrefix(layer) } : {}),
    ...(layer.styleField ? { styleField: layer.styleField } : {}),
    ...(layer.styleMap ? { styleMap: layer.styleMap } : {}),
    ...(layer.style ? { style: layer.style } : {}),
  }))
  await fs.writeText(configPath, `${JSON.stringify(raw, null, 2)}\n`)
}

export async function ensureEmptyLayerTable(
  fs: WorkspaceFs,
  config: MapConfig,
  layer: MapLayerConfig,
): Promise<void> {
  const gp = await readWorkspaceGeoPackage(fs, config)
  try {
    await ensureFeatureTable(gp, layerGpkgTable(layer), layer.type, config.crs)
    await writeWorkspaceGeoPackage(fs, config, gp)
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
    await insertFeature(gp, table, layer.type, config.crs, locId, geometry, {
      bezeichnung: locId,
    })
    await writeWorkspaceGeoPackage(fs, config, gp)
  } finally {
    gp.close()
  }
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
  const gp = await readWorkspaceGeoPackage(fs, config)
  try {
    let changed = false
    for (const layer of config.layers) {
      const table = layerGpkgTable(layer)
      if (updateFeatureGeometryInTable(gp, table, id, geometry)) changed = true
    }
    if (!changed) throw new Error(`Objekt „${id}“ in keiner Ebene gefunden.`)
    await writeWorkspaceGeoPackage(fs, config, gp)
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
    bezeichnung: fields.bezeichnung != null ? String(fields.bezeichnung) : undefined,
    kategorie: fields.kategorie != null ? String(fields.kategorie) : undefined,
    status: fields.status != null ? String(fields.status) : undefined,
    kennzeichen: fields.kennzeichen != null ? String(fields.kennzeichen) : undefined,
    pruefdatum: fields.pruefdatum != null ? String(fields.pruefdatum) : undefined,
    notes: fields.notes != null ? String(fields.notes) : undefined,
  }
  const gp = await readWorkspaceGeoPackage(fs, config)
  try {
    let changed = false
    for (const layer of config.layers) {
      if (updateFeatureMetadataInTable(gp, layerGpkgTable(layer), id, payload)) changed = true
    }
    if (!changed) throw new Error(`Objekt „${id}“ in keiner Ebene gefunden.`)
    await writeWorkspaceGeoPackage(fs, config, gp)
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
    if (changed) await writeWorkspaceGeoPackage(fs, config, gp)
    return changed
  } finally {
    gp.close()
  }
}

/** Legacy: GeoJSON-Pfad für Tests/Migration. */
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