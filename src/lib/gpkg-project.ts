import type { BasemapId, CrsName, LayerKind, MapLayerConfig } from '../types'
import { DEFAULT_GPKG_FILE } from './gpkg/fsmap-gpkg'
import type { GeoPackage } from './gpkg/fsmap-gpkg'
import { looksLikeGeoPackage } from './gpkg/gpkg-bytes'
import { loadEmptyGeoPackageTemplateBytes } from './gpkg/empty-template'
import {
  ensureFeatureTable,
  exportGeoPackageBytes,
  openGeoPackageBytes,
} from './gpkg/fsmap-gpkg'
import type { WorkspaceFs } from './workspace-fs'
import { ensureGpkgWorkspaceWriteAccess } from './workspace-gpkg'

export function defaultSidecarConfig(options: {
  title: string
  crs: CrsName
  basemap: BasemapId
  localTiles: boolean
  tilesDir?: string
  layers?: MapLayerConfig[]
}): Record<string, unknown> {
  const simple = options.crs === 'Simple'
  const layers: MapLayerConfig[] = options.layers ?? [
    {
      id: 'objekte',
      label: 'Objekte',
      file: DEFAULT_GPKG_FILE,
      table: 'objekte',
      type: 'mixed',
      visible: true,
      idPrefix: 'OBJ',
      crs: options.crs,
    },
  ]
  return {
    version: 2,
    title: options.title.trim() || 'Lageplan',
    crs: options.crs,
    basemap: simple ? 'none' : options.basemap === 'none' ? 'osm' : options.basemap,
    localTiles: options.localTiles,
    ...(options.localTiles && options.tilesDir ? { tilesDir: options.tilesDir } : {}),
    center: simple ? [0, 0] : [53.6, 10.0],
    initialZoom: simple ? 0 : 17,
    minZoom: simple ? -2 : 2,
    maxNativeZoom: simple ? 4 : 19,
    maxZoom: simple ? 8 : 25,
    tileFormat: 'png',
    layers: layers.map((layer, index) => ({
      id: layer.id || `layer-${index + 1}`,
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
}

export async function createFreshGeoPackageBytes(
  crs: CrsName,
  layers: { table: string; type: LayerKind }[],
): Promise<Uint8Array> {
  const onlyDefaultLayer =
    layers.length === 1 &&
    layers[0].table === 'objekte' &&
    layers[0].type === 'polygon'
  if (onlyDefaultLayer) {
    return loadEmptyGeoPackageTemplateBytes()
  }
  const gp = await openGeoPackageBytes(null)
  try {
    for (const layer of layers) {
      await ensureFeatureTable(gp, layer.table, layer.type, crs)
    }
    return exportGeoPackageBytes(gp)
  } finally {
    gp.close()
  }
}

export async function bootstrapNewGpkgProject(
  fs: WorkspaceFs,
  options: {
    title: string
    crs: CrsName
    basemap: BasemapId
    localTiles: boolean
  },
): Promise<void> {
  if (!fs.writeBlob || !fs.writeText) throw new Error('Schreibzugriff fehlt.')
  await ensureGpkgWorkspaceWriteAccess(fs)
  const layers = [{ table: 'objekte', type: 'mixed' as LayerKind }]
  const bytes = await createFreshGeoPackageBytes(options.crs, layers)
  await fs.writeBlob(
    fs.gpkgName,
    new Blob([new Uint8Array(bytes)], { type: 'application/geopackage+sqlite3' }),
  )
  const doc = defaultSidecarConfig({
    ...options,
    tilesDir: options.localTiles ? 'tiles' : undefined,
    layers: [
      {
        id: 'objekte',
        label: 'Objekte',
        file: DEFAULT_GPKG_FILE,
        table: 'objekte',
        type: 'mixed',
        visible: true,
        idPrefix: 'OBJ',
      },
    ],
  })
  await fs.writeText(fs.sidecarName, `${JSON.stringify(doc, null, 2)}\n`)
  await assertBootstrappedGpkgProject(fs)
}

export function listUserFeatureTables(gp: GeoPackage): string[] {
  const tables = gp
    .getFeatureTables()
    .filter((t) => !t.startsWith('gpkg_') && !t.startsWith('sqlite_') && !t.startsWith('rtree_'))
  if (tables.length) return tables
  if (gp.hasFeatureTable('objekte')) return ['objekte']
  return tables
}

export async function assertBootstrappedGpkgProject(fs: WorkspaceFs): Promise<void> {
  const sidecarText = await fs.readText(fs.sidecarName)
  if (!sidecarText?.trim()) {
    throw new Error(`${fs.sidecarName} fehlt im Projektordner — Anlegen bitte wiederholen.`)
  }
  try {
    JSON.parse(sidecarText)
  } catch {
    throw new Error(`${fs.sidecarName} ist kein gültiges JSON.`)
  }
  const blob = await fs.readBlob(fs.gpkgName)
  if (!blob?.size) {
    throw new Error(`${fs.gpkgName} ist leer — Anlegen bitte wiederholen.`)
  }
  const bytes = new Uint8Array(await blob.arrayBuffer())
  if (!looksLikeGeoPackage(bytes)) {
    throw new Error(`${fs.gpkgName} enthält keine gültige GeoPackage-Struktur.`)
  }
  const gp = await openGeoPackageBytes(bytes)
  try {
    const tables = listUserFeatureTables(gp)
    if (!tables.length) {
      throw new Error('In der GeoPackage wurden keine Feature-Tabellen gefunden (z. B. objekte).')
    }
  } finally {
    gp.close()
  }
}

export async function discoverLayersFromGpkg(gp: GeoPackage): Promise<MapLayerConfig[]> {
  const tables = listUserFeatureTables(gp)
  return tables.map((table, index) => ({
    id: table.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24) || `layer-${index + 1}`,
    label: table,
    file: DEFAULT_GPKG_FILE,
    table,
    type: 'mixed' as LayerKind,
    visible: true,
  }))
}