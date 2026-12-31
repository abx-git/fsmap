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

  it('defaults legacy maps without basemap fields to web basemap for CRS', () => {
    const config = parseMapConfig({ version: 1, title: 'Alt', crs: 'EPSG3857', layers: [] })
    expect(config.basemap).toBe('osm')
    expect(config.localTiles).toBe(false)
  })

  it('reads plan image basemap for Simple', () => {
    const config = parseMapConfig({
      version: 1,
      title: 'Plan',
      crs: 'Simple',
      basemap: 'planImage',
      planImage: { file: 'plan/lageplan.png' },
      layers: [],
    })
    expect(config.basemap).toBe('planImage')
    expect(config.planImage?.file).toBe('plan/lageplan.png')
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
