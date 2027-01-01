import type { MapConfig, MapLayerConfig } from '../../types'
import type { WorkspaceFs } from '../workspace-fs'
import { loadEmptyGeoPackageTemplateBytes } from './empty-template'
import {
  exportGeoPackageBytes,
  layerTableName,
  openGeoPackageBytes,
  readFeatureCollection,
  type GeoPackage,
} from './fsmap-gpkg'

export function geopackageBlobPath(fs: WorkspaceFs): string {
  return fs.gpkgName
}

export function layerGpkgTable(layer: MapLayerConfig): string {
  return layerTableName(layer.id, layer.table)
}

export async function readWorkspaceGeoPackage(
  fs: WorkspaceFs,
  _config?: MapConfig,
): Promise<GeoPackage> {
  const blob = await fs.readBlob(geopackageBlobPath(fs))
  if (!blob?.size) {
    const template = await loadEmptyGeoPackageTemplateBytes()
    return openGeoPackageBytes(template)
  }
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return openGeoPackageBytes(bytes)
}

export async function writeWorkspaceGeoPackage(fs: WorkspaceFs, gp: GeoPackage): Promise<void> {
  if (!fs.writeBlob) throw new Error('Schreibzugriff fehlt.')
  const bytes = await exportGeoPackageBytes(gp)
  await fs.writeBlob(
    geopackageBlobPath(fs),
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