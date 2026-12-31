#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GeoPackageAPI } from '@ngageoint/geopackage'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const sampleDir = path.join(__dirname, '..', 'public', 'sample-workspace', '_map')
const configPath = path.join(sampleDir, 'map.config.json')
const gpkgPath = path.join(sampleDir, 'data.gpkg')

const config = JSON.parse(fs.readFileSync(configPath, 'utf8'))
if (fs.existsSync(gpkgPath)) fs.unlinkSync(gpkgPath)

const gp = await GeoPackageAPI.create()

for (const layer of config.layers) {
  if (!String(layer.file).endsWith('.geojson')) continue
  const geoPath = path.join(sampleDir, layer.file)
  const collection = JSON.parse(fs.readFileSync(geoPath, 'utf8'))
  const table = layer.table || layer.id.replace(/[^a-zA-Z0-9_]/g, '_')
  const features = collection.features.map((f) => {
    const locId = f.properties?.locId ?? f.properties?.loc_id
    return {
      type: 'Feature',
      properties: {
        loc_id: locId,
        status: f.properties?.status ?? '',
        bezeichnung: f.properties?.bezeichnung ?? locId,
      },
      geometry: f.geometry,
    }
  })
  await gp.addGeoJSONFeaturesToGeoPackage(features, table, true)
  layer.file = 'data.gpkg'
  layer.table = table
}

config.geopackage = 'data.gpkg'
fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`)
const out = await gp.export()
fs.writeFileSync(gpkgPath, Buffer.from(out))
gp.close()
console.log('Wrote', gpkgPath)