import { describe, expect, it } from 'vitest'
import { basemapIdsForCrs, defaultBasemapForCrs } from './basemaps'

describe('basemaps', () => {
  it('defaults EPSG3857 to OpenStreetMap', () => {
    expect(defaultBasemapForCrs('EPSG3857')).toBe('osm')
  })

  it('lists OpenStreetMap first for EPSG3857', () => {
    expect(basemapIdsForCrs('EPSG3857')[0]).toBe('osm')
  })
})