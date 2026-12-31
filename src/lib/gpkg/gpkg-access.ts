import type { MapConfig, MapLayerConfig } from '../../types'
import type { WorkspaceFs } from '../workspace-fs'
import { mapJoin } from '../load-map'
import {
  DEFAULT_GPKG_FILE,
  exportGeoPackageBytes,
  importGeoJsonTable,
  layerTableName,
  openGeoPackageBytes,
  readFeatureCollection,
  type GeoPackage,
} from './fsmap-gpkg'

export function geopackagePath(config: MapConfig): string {
  const rel = config.geopackage?.trim() || DEFAULT_GPKG_FILE
  return mapJoin(config.mapDir, rel)
}

export function layerGpkgTable(layer: MapLayerConfig): string {
  return layerTableName(layer.id, layer.table)
}

export function isLegacyGeoJsonLayer(layer: MapLayerConfig): boolean {
  return layer.file.toLowerCase().endsWith('.geojson')
}

export async function readWorkspaceGeoPackage(
  fs: WorkspaceFs,
  config: MapConfig,
): Promise<GeoPackage> {
  const path = geopackagePath(config)
  const blob = await fs.readBlob(path)
  if (!blob) {
    return openGeoPackageBytes(null)
  }
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return openGeoPackageBytes(bytes)
}

export async function writeWorkspaceGeoPackage(
  fs: WorkspaceFs,
  config: MapConfig,
  gp: GeoPackage,
): Promise<void> {
  if (!fs.writeBlob) throw new Error('Schreibzugriff fehlt.')
  const path = geopackagePath(config)
  const bytes = await exportGeoPackageBytes(gp)
  await fs.writeBlob(
    path,
    new Blob([new Uint8Array(bytes)], { type: 'application/geopackage+sqlite3' }),
  )
}

export async function loadLayerFeatureCollection(
  gp: GeoPackage,
  layer: MapLayerConfig,
): Promise<GeoJSON.FeatureCollection> {
  const table = layerGpkgTable(layer)
  return readFeatureCollection(gp, table)
}

export async function migrateLegacyGeoJsonLayers(
  fs: WorkspaceFs,
  config: MapConfig,
  layers: MapLayerConfig[],
): Promise<{ config: MapConfig; layers: MapLayerConfig[]; migrated: boolean }> {
  const legacy = layers.filter(isLegacyGeoJsonLayer)
  if (legacy.length === 0) {
    return { config, layers, migrated: false }
  }
  if (!fs.writeBlob) {
    return { config, layers, migrated: false }
  }

  const gp = await readWorkspaceGeoPackage(fs, config)
  const nextLayers: MapLayerConfig[] = []

  for (const layer of layers) {
    if (!isLegacyGeoJsonLayer(layer)) {
      nextLayers.push(layer)
      continue
    }
    const path = mapJoin(config.mapDir, layer.file)
    const text = await fs.readText(path)
    if (text?.trim()) {
      const collection = JSON.parse(text) as GeoJSON.FeatureCollection
      const table = layerGpkgTable(layer)
      await importGeoJsonTable(gp, table, layer.type, config.crs, collection)
    }
    const { file: _file, ...rest } = layer
    nextLayers.push({
      ...rest,
      file: config.geopackage?.trim() || DEFAULT_GPKG_FILE,
      table: layerGpkgTable(layer),
    })
  }

  await writeWorkspaceGeoPackage(fs, config, gp)
  gp.close()

  const nextConfig: MapConfig = {
    ...config,
    geopackage: config.geopackage?.trim() || DEFAULT_GPKG_FILE,
    layers: nextLayers,
  }
  return { config: nextConfig, layers: nextLayers, migrated: true }
}

// typo fix - writeWorkspaceGeoPackage(fs, config, gp) not config twice