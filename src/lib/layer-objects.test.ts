import { describe, expect, it } from 'vitest'
import { locIdsInLayer, neighborLocId, objectListIndex } from './layer-objects'
import type { LoadedLayer } from '../types'

function layer(features: GeoJSON.Feature[]): LoadedLayer {
  return {
    config: {
      id: 'objekte',
      label: 'Objekte',
      file: 'data.gpkg',
      type: 'polygon',
      visible: true,
    },
    geojson: { type: 'FeatureCollection', features },
  }
}

describe('layer-objects', () => {
  it('collects and sorts loc_ids in a layer', () => {
    const point = { type: 'Point' as const, coordinates: [0, 0] }
    const ids = locIdsInLayer(
      layer([
        { type: 'Feature', properties: { loc_id: 'OBJ-A10' }, geometry: point },
        { type: 'Feature', properties: { loc_id: 'OBJ-A2' }, geometry: point },
        { type: 'Feature', properties: { loc_id: '__fsmap_init__' }, geometry: point },
      ]),
    )
    expect(ids).toEqual(['OBJ-A2', 'OBJ-A10'])
  })

  it('neighborLocId wraps and handles missing selection', () => {
    const ids = ['A', 'B', 'C']
    expect(neighborLocId(ids, 'B', 1)).toBe('C')
    expect(neighborLocId(ids, 'C', 1)).toBe('A')
    expect(neighborLocId(ids, null, 1)).toBe('A')
    expect(neighborLocId(ids, 'missing', -1)).toBe('C')
    expect(objectListIndex(ids, 'B')).toBe(1)
    expect(objectListIndex(ids, 'x')).toBe(-1)
  })
})