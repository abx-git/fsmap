import type { DatasetRecord, LoadedLayer, LoadedMap, MapConfig } from '../types'
import { discoverLayersFromGpkg, defaultSidecarConfig } from './gpkg-project'
import { normalizeLayerForGpkg } from './gpkg-sidecar'
import { metaFromFeatureProperties, locIdFromProperties } from './gpkg/fsmap-meta'
import {
  geopackageBlobPath,
  layerGpkgTable,
  loadLayerFeatureCollection,
  readWorkspaceGeoPackage,
} from './gpkg/gpkg-access'
import type { WorkspaceFs } from './workspace-fs'
import { parseMapConfig, serializeMapConfig } from './map-config'

function joinPath(...parts: string[]): string {
  return parts
    .map((part) => part.replace(/\\/g, '/').replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/')
}

export async function loadMapWorkspace(fs: WorkspaceFs): Promise<LoadedMap> {
  const configPath = fs.sidecarName
  let rawConfig: unknown = null
  const sidecarText = await fs.readText(configPath)
  if (sidecarText?.trim()) {
    try {
      rawConfig = JSON.parse(sidecarText) as unknown
    } catch {
      throw new Error(`${configPath} ist kein gültiges JSON.`)
    }
  }

  let config: MapConfig
  if (rawConfig) {
    config = parseMapConfig(rawConfig)
  } else {
    const gp = await readWorkspaceGeoPackage(fs)
    try {
      const discovered = await discoverLayersFromGpkg(gp)
      if (!discovered.length) {
        throw new Error(
          `Keine ${fs.sidecarName} und keine Feature-Tabellen in ${fs.gpkgName}. ` +
            'Projekt unvollständig: „Neue GeoPackage“ mit Projektordner neu anlegen oder gültige Datei öffnen.',
        )
      }
      config = parseMapConfig(
        defaultSidecarConfig({
          title: fs.gpkgName.replace(/\.gpkg$/i, ''),
          crs: 'EPSG3857',
          basemap: 'osm',
          localTiles: false,
          layers: discovered,
        }),
      )
    } finally {
      gp.close()
    }
  }

  const warnings: string[] = []
  if (!sidecarText?.trim()) {
    warnings.push(
      `${fs.sidecarName} fehlt — Darstellung aus GeoPackage-Tabellen; beim Speichern wird die Sidecar-Datei angelegt.`,
    )
  }

  const gp = await readWorkspaceGeoPackage(fs, config)
  const loadedLayers: LoadedLayer[] = []
  const records = new Map<string, DatasetRecord>()

  try {
    const gpkgBlob = await fs.readBlob(geopackageBlobPath(fs))
    if (!gpkgBlob?.size) {
      warnings.push('GeoPackage ist leer oder nicht lesbar.')
    }

    const layers = config.layers.map(normalizeLayerForGpkg)
    config = { ...config, layers }

    for (const layer of layers) {
      const table = layerGpkgTable(layer)
      let collection: GeoJSON.FeatureCollection
      try {
        collection = await loadLayerFeatureCollection(gp, layer)
      } catch (err) {
        warnings.push(
          `Ebene „${layer.label}“ (${table}): ${err instanceof Error ? err.message : String(err)}`,
        )
        collection = { type: 'FeatureCollection', features: [] }
      }

      for (const feature of collection.features) {
        const locId = locIdFromProperties(feature.properties)
        if (!locId || locId === '__fsmap_init__') continue
        const gpkgMeta = metaFromFeatureProperties(feature.properties, locId)
        const existing = records.get(locId)
        records.set(locId, {
          locId,
          meta: existing ? { ...existing.meta, ...gpkgMeta, locId } : gpkgMeta,
        })
      }
      loadedLayers.push({ config: layer, geojson: collection })
    }
  } finally {
    gp.close()
  }

  return { config, configPath, layers: loadedLayers, records, warnings }
}

export async function writeSidecarConfig(fs: WorkspaceFs, config: MapConfig): Promise<void> {
  if (!fs.writeText) throw new Error('Schreibzugriff fehlt.')
  await fs.writeText(fs.sidecarName, serializeMapConfig(config))
}

export async function reloadRecord(
  fs: WorkspaceFs,
  locId: string,
  loaded?: LoadedMap,
): Promise<DatasetRecord | null> {
  const id = locId.trim()
  if (!id) return null

  if (loaded) {
    for (const layer of loaded.layers) {
      const feature = layer.geojson.features.find(
        (f) => locIdFromProperties(f.properties) === id,
      )
      if (feature) {
        return {
          locId: id,
          meta: metaFromFeatureProperties(feature.properties, id),
        }
      }
    }
  }

  if (!loaded?.config) return null
  const gp = await readWorkspaceGeoPackage(fs, loaded.config)
  try {
    for (const layer of loaded.config.layers) {
      const collection = await loadLayerFeatureCollection(gp, layer)
      const feature = collection.features.find((f) => locIdFromProperties(f.properties) === id)
      if (feature) {
        return {
          locId: id,
          meta: metaFromFeatureProperties(feature.properties, id),
        }
      }
    }
  } finally {
    gp.close()
  }
  return null
}

/** Pfad zu XYZ-Kacheln relativ zum Workspace (Ordner `tiles/` neben GPKG oder verknüpftes Verzeichnis). */
export function tilesListPrefix(config: MapConfig): string {
  const dir = config.tilesDir?.trim() || 'tiles'
  return dir === 'tiles' ? 'tiles' : joinPath(dir)
}

export function mapJoin(...parts: string[]): string {
  return joinPath(...parts)
}