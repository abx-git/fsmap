import { describe, expect, it } from 'vitest'
import { basemapAfterCrsChange } from './map-crs'

describe('basemapAfterCrsChange', () => {
  it('EPSG3857 from none enables OpenStreetMap', () => {
    expect(basemapAfterCrsChange('EPSG3857', 'none', false)).toEqual({
      basemap: 'osm',
      localTiles: false,
    })
  })

  it('EPSG3857 from localTiles keeps tiles as extra on osm', () => {
    expect(basemapAfterCrsChange('EPSG3857', 'localTiles', true)).toEqual({
      basemap: 'osm',
      localTiles: true,
    })
  })

  it('Simple drops web basemap', () => {
    expect(basemapAfterCrsChange('Simple', 'osm', false)).toEqual({
      basemap: 'none',
      localTiles: false,
    })
  })

  it('Simple keeps local tiles mode', () => {
    expect(basemapAfterCrsChange('Simple', 'localTiles', true)).toEqual({
      basemap: 'localTiles',
      localTiles: true,
    })
  })
})