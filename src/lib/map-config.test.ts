import { describe, expect, it } from 'vitest'
import { parseMapConfig } from './map-config'

describe('parseMapConfig', () => {
  it('reads the documented schema and Simple CRS', () => {
    const config = parseMapConfig({
      version: 1,
      title: 'Lageplan Flugplatz',
      crs: 'Simple',
      center: [0, 0],
      initialZoom: 2,
      minZoom: 0,
      maxNativeZoom: 4,
      maxZoom: 8,
      tileFormat: 'png',
      layers: [
        {
          id: 'stellplaetze',
          label: 'Stellplätze',
          file: 'layers/stellplaetze.geojson',
          type: 'polygon',
          visible: true,
          styleField: 'status',
          styleMap: { frei: { color: '#16a34a', fillOpacity: 0.35 } },
        },
      ],
    })
    expect(config.crs).toBe('Simple')
    expect(config.layers).toHaveLength(1)
    expect(config.layers[0]?.styleMap?.frei?.color).toBe('#16a34a')
    expect(config.maxZoom).toBe(8)
  })

  it('rejects unknown versions', () => {
    expect(() => parseMapConfig({ version: 2 })).toThrow(/Version/)
  })

  it('defaults legacy maps to local tiles only', () => {
    const config = parseMapConfig({ version: 1, title: 'Alt', crs: 'EPSG3857', layers: [] })
    expect(config.basemap).toBe('localTiles')
    expect(config.localTiles).toBe(true)
  })

  it('reads basemap and optional local tile extra', () => {
    const config = parseMapConfig({
      version: 1,
      title: 'Neu',
      crs: 'EPSG3857',
      basemap: 'osm',
      localTiles: false,
      layers: [],
    })
    expect(config.basemap).toBe('osm')
    expect(config.localTiles).toBe(false)
  })
})
