#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  GeoPackageAPI,
  SqljsAdapter,
  Context,
  CanvasKitCanvasAdapter,
} from '@ngageoint/geopackage'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const wasmPath = path.join(
  __dirname,
  '..',
  'node_modules',
  '@ngageoint',
  'geopackage',
  'dist',
  'sql-wasm.wasm',
)
SqljsAdapter.setSqljsWasmLocateFile(() => pathToFileURL(wasmPath).href)
Context.setupCustomContext(SqljsAdapter, CanvasKitCanvasAdapter)
await Context.initializeContext()

const legacyDir = path.join(__dirname, '..', 'public', 'sample-workspace', '_map')
const sampleDir = path.join(__dirname, '..', 'public', 'sample')
const gpkgName = 'flugplatz.gpkg'
const gpkgPath = path.join(sampleDir, gpkgName)
const sidecarPath = path.join(sampleDir, 'flugplatz.fsmap.json')
const tilesSrc = path.join(legacyDir, 'tiles')

const legacyConfigPath = path.join(legacyDir, 'map.config.json')
let legacyConfig = null
if (fs.existsSync(legacyConfigPath)) {
  legacyConfig = JSON.parse(fs.readFileSync(legacyConfigPath, 'utf8'))
}

fs.mkdirSync(sampleDir, { recursive: true })

const gp = await GeoPackageAPI.create()

const layers = legacyConfig?.layers ?? [
  { id: 'stellplaetze', label: 'Stellplätze', table: 'stellplaetze', type: 'multipolygon' },
  { id: 'hydranten', label: 'Hydranten', table: 'hydranten', type: 'point' },
]

for (const layer of layers) {
  const geoPath = legacyConfig ? path.join(legacyDir, layer.file) : null
  if (geoPath && fs.existsSync(geoPath)) {
    const collection = JSON.parse(fs.readFileSync(geoPath, 'utf8'))
    const table = layer.table || layer.id
    const features = collection.features.map((f) => ({
      type: 'Feature',
      properties: {
        loc_id: f.properties?.locId ?? f.properties?.loc_id,
        status: f.properties?.status ?? '',
        bezeichnung: f.properties?.bezeichnung ?? f.properties?.locId,
        kennzeichen: f.properties?.kennzeichen ?? '',
      },
      geometry: f.geometry,
    }))
    await gp.addGeoJSONFeaturesToGeoPackage(features, table, true)
  }
}

const out = await gp.export()
fs.writeFileSync(gpkgPath, Buffer.from(out))
gp.close()

const sidecar = {
  version: 2,
  title: legacyConfig?.title ?? 'Beispiel Flugplatz',
  crs: legacyConfig?.crs ?? 'EPSG3857',
  basemap: 'osm',
  localTiles: true,
  tilesDir: 'tiles',
  center: legacyConfig?.center ?? [53.6312, 9.9881],
  initialZoom: legacyConfig?.initialZoom ?? 17,
  minZoom: legacyConfig?.minZoom ?? 15,
  maxNativeZoom: legacyConfig?.maxNativeZoom ?? 19,
  maxZoom: legacyConfig?.maxZoom ?? 22,
  tileFormat: 'png',
  layers: layers.map((layer) => ({
    id: layer.id,
    label: layer.label,
    table: layer.table || layer.id,
    type: layer.type,
    visible: layer.visible !== false,
    ...(layer.idPrefix ? { idPrefix: layer.idPrefix } : {}),
    ...(layer.styleField ? { styleField: layer.styleField } : {}),
    ...(layer.styleMap ? { styleMap: layer.styleMap } : {}),
  })),
}
fs.writeFileSync(sidecarPath, `${JSON.stringify(sidecar, null, 2)}\n`)

const tilesDest = path.join(sampleDir, 'tiles')
if (fs.existsSync(tilesSrc)) {
  fs.cpSync(tilesSrc, tilesDest, { recursive: true })
}

const manifestFiles = ['flugplatz.gpkg', 'flugplatz.fsmap.json']
function walk(rel) {
  const full = path.join(sampleDir, rel)
  for (const name of fs.readdirSync(full)) {
    const child = rel ? `${rel}/${name}` : name
    const stat = fs.statSync(path.join(sampleDir, child))
    if (stat.isFile()) manifestFiles.push(child)
    else walk(child)
  }
}
if (fs.existsSync(tilesDest)) walk('tiles')

fs.writeFileSync(
  path.join(sampleDir, 'manifest.json'),
  `${JSON.stringify({ gpkg: gpkgName, files: [...new Set(manifestFiles)].sort() }, null, 2)}\n`,
)
console.log('Wrote sample', gpkgPath)