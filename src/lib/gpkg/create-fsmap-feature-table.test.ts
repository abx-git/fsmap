import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BoundingBox, GeoPackageAPI } from '@ngageoint/geopackage'
import { createFsmapFeatureTable } from './create-fsmap-feature-table'
import { ensureFeatureTable, insertFeature, readFeatureCollection } from './fsmap-gpkg'

function templateBytes(): Uint8Array {
  const file = path.join(process.cwd(), 'public', 'fsmap-empty.gpkg')
  return new Uint8Array(readFileSync(file))
}

describe('create fsmap feature table', () => {
  it('indexes a new layer so features can be read without nga_geometry_index', async () => {
    const gp = await GeoPackageAPI.open(templateBytes())
    try {
      await ensureFeatureTable(gp, 'flugplatz', 'mixed', 'EPSG3857')
      expect(gp.getFeatureDao('flugplatz').isIndexed()).toBe(true)
      expect(readFeatureCollection(gp, 'flugplatz').features).toEqual([])

      await insertFeature(gp, 'flugplatz', 'mixed', 'EPSG3857', 'FLU-A01', {
        type: 'Polygon',
        coordinates: [
          [
            [10, 53],
            [10.1, 53],
            [10.1, 53.1],
            [10, 53.1],
            [10, 53],
          ],
        ],
      })
      const loaded = readFeatureCollection(gp, 'flugplatz')
      expect(loaded.features).toHaveLength(1)
      expect(loaded.features[0]?.properties?.locId).toBe('FLU-A01')
    } finally {
      gp.close()
    }
  })

  it('reads an unindexed layer that was created without a geometry index', async () => {
    const gp = await GeoPackageAPI.open(templateBytes())
    try {
      createFsmapFeatureTable(gp, 'flugplatz', 'EPSG3857')
      expect(gp.getFeatureDao('flugplatz').isIndexed()).toBe(false)
      expect(() =>
        gp.queryForGeoJSONFeaturesInTable('flugplatz', new BoundingBox(-180, 180, -90, 90)),
      ).toThrow(/nga_geometry_index/)
      expect(readFeatureCollection(gp, 'flugplatz').features).toEqual([])
    } finally {
      gp.close()
    }
  })
})
