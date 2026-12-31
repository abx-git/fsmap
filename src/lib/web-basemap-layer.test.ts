import { describe, expect, it } from 'vitest'
import { basemapDefinition } from './basemaps'
import { webBasemapTileOptions } from './web-basemap-tile-options'

describe('webBasemapTileOptions', () => {
  it('does not set subdomains when omitted (Leaflet default)', () => {
    const def = basemapDefinition('esriImagery')
    expect(def).toBeDefined()
    const opts = webBasemapTileOptions(def!, 20)
    expect(opts.subdomains).toBeUndefined()
    expect(opts.maxZoom).toBe(20)
  })

  it('passes subdomains for OSM-style URLs', () => {
    const def = basemapDefinition('opentopomap')
    expect(def).toBeDefined()
    const opts = webBasemapTileOptions(def!, 25)
    expect(opts.subdomains).toBe('abc')
    expect(opts.maxNativeZoom).toBe(17)
    expect(opts.maxZoom).toBe(25)
  })
})