import { describe, expect, it } from 'vitest'
import { parseMapConfig } from './map-config'

describe('parseMapConfig', () => {
  it('reads fsmap sidecar v2', () => {
    const config = parseMapConfig({
      version: 2,
      title: 'Testplan',
      crs: 'Simple',
      basemap: 'none',
      localTiles: false,
      tilesDir: 'tiles',
      center: [0, 0],
      layers: [{ id: 'objekte', label: 'Objekte', table: 'objekte', type: 'polygon', visible: true }],
    })
    expect(config.version).toBe(2)
    expect(config.crs).toBe('Simple')
    expect(config.layers[0].table).toBe('objekte')
  })

  it('parses per-layer crs', () => {
    const config = parseMapConfig({
      version: 2,
      title: 'T',
      crs: 'EPSG3857',
      basemap: 'osm',
      localTiles: false,
      layers: [
        { id: 'geo', label: 'Geo', table: 'geo', type: 'mixed', visible: true, crs: 'EPSG3857' },
        { id: 'plan', label: 'Plan', table: 'plan', type: 'mixed', visible: true, crs: 'Simple' },
      ],
    })
    expect(config.layers[0].crs).toBe('EPSG3857')
    expect(config.layers[1].crs).toBe('Simple')
  })

  it('rejects non-v2', () => {
    expect(() => parseMapConfig({ version: 1, layers: [] })).toThrow(/Version/)
  })

  it('parses basemap and local tiles', () => {
    const config = parseMapConfig({
      version: 2,
      title: 'T',
      crs: 'EPSG3857',
      basemap: 'cartoLight',
      localTiles: true,
      layers: [],
    })
    expect(config.basemap).toBe('cartoLight')
    expect(config.localTiles).toBe(true)
    expect(config.tilesDir).toBe('tiles')
  })
})