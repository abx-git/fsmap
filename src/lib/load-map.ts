import type { DatasetRecord, LoadedLayer, LoadedMap, MapConfig } from '../types'
import { defaultMapDir, parseFsmapRootConfig, parseMapConfig } from './map-config'
import { flattenMeta } from './meta'
import { metaFromFeatureProperties, locIdFromProperties } from './gpkg/fsmap-meta'
import {
  geopackagePath,
  isLegacyGeoJsonLayer,
  layerGpkgTable,
  loadLayerFeatureCollection,
  migrateLegacyGeoJsonLayers,
  readWorkspaceGeoPackage,
} from './gpkg/gpkg-access'
import { writeMapConfigLayers } from './layer-data'
import type { WorkspaceFs } from './workspace-fs'

function joinPath(...parts: string[]): string {
  return parts
    .map((part) => part.replace(/\\/g, '/').replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/')
}

async function readJson(fs: WorkspaceFs, path: string): Promise<unknown | null> {
  const text = await fs.readText(path)
  if (!text?.trim()) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new Error(`${path} ist kein gültiges JSON.`)
  }
}

export async function resolveMapDir(fs: WorkspaceFs): Promise<string> {
  const rootCfg = await readJson(fs, 'fsmap.config.json')
  const fromRoot = rootCfg ? parseFsmapRootConfig(rootCfg).mapDir : undefined
  const preferred = fromRoot || defaultMapDir()
  if (await fs.existsDir(preferred)) return preferred
  if (await fs.readText('map.config.json')) return ''
  throw new Error(
    `Kein Kartenordner gefunden. Erwartet wird „${preferred}/map.config.json“ im Workspace-Stamm.`,
  )
}

async function loadOptionalRbase(
  fs: WorkspaceFs,
  locId: string,
): Promise<Pick<DatasetRecord, 'raw' | 'attachments' | 'folderName'> | null> {
  if (!(await fs.existsDir(locId))) return null
  const rawUnknown = await readJson(fs, joinPath(locId, 'meta.json'))
  const raw =
    rawUnknown && typeof rawUnknown === 'object' && rawUnknown !== null
      ? (rawUnknown as Record<string, unknown>)
      : {}
  const children = await fs.listNames(locId)
  const attachments = children
    .filter((entry) => entry.kind === 'file' && entry.name !== 'meta.json')
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'de'))
  return { folderName: locId, raw, attachments }
}

function mergeRecord(
  locId: string,
  gpkgMeta: ReturnType<typeof metaFromFeatureProperties>,
  rbase: Awaited<ReturnType<typeof loadOptionalRbase>>,
): DatasetRecord {
  if (!rbase) {
    return {
      locId,
      folderName: locId,
      meta: gpkgMeta,
      source: 'gpkg',
      raw: {},
      attachments: [],
    }
  }
  const rbaseMeta = flattenMeta(rbase.raw, locId)
  const meta = { ...rbaseMeta, ...gpkgMeta, locId }
  return {
    locId,
    folderName: rbase.folderName,
    meta,
    source: 'gpkg+rbase',
    raw: rbase.raw,
    attachments: rbase.attachments,
  }
}

export async function loadMapWorkspace(fs: WorkspaceFs): Promise<LoadedMap> {
  const mapDir = await resolveMapDir(fs)
  const configPath = joinPath(mapDir, 'map.config.json')
  const rawConfig = await readJson(fs, configPath)
  if (!rawConfig) {
    throw new Error(`${configPath} fehlt.`)
  }
  let config: MapConfig = parseMapConfig(rawConfig, mapDir || defaultMapDir())
  config.mapDir = mapDir
  if (!config.geopackage) {
    config = { ...config, geopackage: 'data.gpkg' }
  }

  let layers = config.layers
  if (layers.some(isLegacyGeoJsonLayer) && fs.writeBlob) {
    const migration = await migrateLegacyGeoJsonLayers(fs, config, layers)
    if (migration.migrated) {
      config = migration.config
      layers = migration.layers
      config.layers = layers
      await writeMapConfigLayers(fs, configPath, layers, config.geopackage)
    }
  }

  const warnings: string[] = []
  const gp = await readWorkspaceGeoPackage(fs, config)
  const loadedLayers: LoadedLayer[] = []
  const records = new Map<string, DatasetRecord>()

  try {
    const gpkgPath = geopackagePath(config)
    if (!(await fs.readBlob(gpkgPath)) && layers.length > 0) {
      warnings.push(`GeoPackage ${gpkgPath} fehlt noch — Ebenen starten leer.`)
    }

    for (const layer of layers) {
      const table = layerGpkgTable(layer)
      let collection: GeoJSON.FeatureCollection
      try {
        if (isLegacyGeoJsonLayer(layer)) {
          const legacyPath = mapJoin(mapDir, layer.file)
          const text = await fs.readText(legacyPath)
          if (text?.trim()) {
            collection = JSON.parse(text) as GeoJSON.FeatureCollection
          } else {
            collection = { type: 'FeatureCollection', features: [] }
          }
        } else {
          collection = await loadLayerFeatureCollection(gp, layer)
        }
      } catch (err) {
        warnings.push(
          `Ebene „${layer.label}“ (${table}): ${err instanceof Error ? err.message : String(err)}`,
        )
        collection = { type: 'FeatureCollection', features: [] }
      }

      for (const feature of collection.features) {
        const locId = locIdFromProperties(feature.properties)
        if (!locId) continue
        const gpkgMeta = metaFromFeatureProperties(feature.properties, locId)
        const existing = records.get(locId)
        if (!existing) {
          const rbase = await loadOptionalRbase(fs, locId)
          records.set(locId, mergeRecord(locId, gpkgMeta, rbase))
        } else {
          records.set(locId, {
            ...existing,
            meta: { ...existing.meta, ...gpkgMeta, locId },
          })
        }
      }
      loadedLayers.push({ config: layer, geojson: collection })
    }
  } finally {
    gp.close()
  }

  return { config, configPath, layers: loadedLayers, records, warnings }
}

export async function reloadRecord(
  fs: WorkspaceFs,
  locId: string,
  loaded?: LoadedMap,
): Promise<DatasetRecord | null> {
  const id = locId.trim()
  if (!id) return null

  let gpkgMeta = metaFromFeatureProperties(null, id)
  if (loaded) {
    for (const layer of loaded.layers) {
      const feature = layer.geojson.features.find(
        (f) => locIdFromProperties(f.properties) === id,
      )
      if (feature) {
        gpkgMeta = metaFromFeatureProperties(feature.properties, id)
        break
      }
    }
  }

  const rbase = await loadOptionalRbase(fs, id)
  if (!rbase && gpkgMeta.locId === id && Object.keys(gpkgMeta).length <= 1) {
    return null
  }
  return mergeRecord(id, gpkgMeta, rbase)
}

export function mapJoin(...parts: string[]): string {
  return joinPath(...parts)
}