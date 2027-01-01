import { describe, expect, it } from 'vitest'
import { newLayerConfig, replaceFeatureGeometry, suggestLocIdForPrefix } from './layer-data'
import type { LoadedLayer } from '../types'

describe('layer-data', () => {
  it('suggestLocIdForPrefix increments suffix', () => {
    expect(suggestLocIdForPrefix('SPL', ['SPL-A07', 'SPL-A08'])).toBe('SPL-A09')
    expect(suggestLocIdForPrefix('FWS', ['FWS-015'])).toMatch(/^FWS-/)
  })

  it('newLayerConfig avoids duplicate ids and stores layer crs', () => {
    const a = newLayerConfig([], 'EPSG3857', { label: 'Hydranten', idPrefix: 'FWS' })
    const b = newLayerConfig([a], 'EPSG3857', { label: 'Hydranten 2', crs: 'Simple' })
    expect(a.id).toBe('hydranten')
    expect(b.id).not.toBe(a.id)
    expect(a.file).toBe('data.gpkg')
    expect(a.type).toBe('mixed')
    expect(a.idPrefix).toBe('FWS')
    expect(a.crs).toBe('EPSG3857')
    expect(b.crs).toBe('Simple')
  })

  it('replaceFeatureGeometry updates only the matching locId', () => {
    const layers: LoadedLayer[] = [
      {
        config: newLayerConfig([], 'EPSG3857', { label: 'Objekte' }),
        geojson: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { locId: 'OBJ-A01' },
              geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] },
            },
            {
              type: 'Feature',
              properties: { locId: 'OBJ-A02' },
              geometry: { type: 'Polygon', coordinates: [[[2, 2], [3, 2], [3, 3], [2, 2]]] },
            },
          ],
        },
      },
    ]
    const moved: GeoJSON.Polygon = {
      type: 'Polygon',
      coordinates: [[[4, 4], [5, 4], [5, 5], [4, 4]]],
    }
    const next = replaceFeatureGeometry(layers, 'OBJ-A01', moved)
    expect(next[0]?.geojson.features[0]?.geometry).toEqual(moved)
    expect(next[0]?.geojson.features[1]?.geometry).toEqual(layers[0]?.geojson.features[1]?.geometry)
  })
})