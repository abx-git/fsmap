import { describe, expect, it } from 'vitest'
import { basemapAfterCrsChange } from './map-crs'

describe('basemapAfterCrsChange', () => {
  it('EPSG3857 from none enables OpenStreetMap', () => {
    expect(basemapAfterCrsChange('EPSG3857', 'none', false)).toEqual({
      basemap: 'osm',
      localTiles: false,
    })
  })

  it('EPSG3857 keeps basemap and tile extra', () => {
    expect(basemapAfterCrsChange('EPSG3857', 'cartoLight', true)).toEqual({
      basemap: 'cartoLight',
      localTiles: true,
    })
  })

  it('Simple drops web basemap', () => {
    expect(basemapAfterCrsChange('Simple', 'osm', false)).toEqual({
      basemap: 'none',
      localTiles: false,
    })
  })

  it('Simple keeps local tiles flag', () => {
    expect(basemapAfterCrsChange('Simple', 'osm', true)).toEqual({
      basemap: 'none',
      localTiles: true,
    })
  })
})