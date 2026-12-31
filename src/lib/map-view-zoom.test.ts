import { describe, expect, it } from 'vitest'
import { mapZoomLimitsForView, WEB_BASEMAP_MAX_ZOOM_FLOOR } from './map-view-zoom'

describe('mapZoomLimitsForView', () => {
  it('erweitert maxZoom bei Web-Basemap trotz kleinem Lageplan-Config', () => {
    const limits = mapZoomLimitsForView(
      { crs: 'EPSG3857', minZoom: 16, maxZoom: 19 },
      true,
    )
    expect(limits.minZoom).toBe(2)
    expect(limits.maxZoom).toBe(WEB_BASEMAP_MAX_ZOOM_FLOOR)
  })

  it('lässt Simple-Unzoom unverändert', () => {
    const limits = mapZoomLimitsForView(
      { crs: 'Simple', minZoom: -2, maxZoom: 8 },
      false,
    )
    expect(limits).toEqual({ minZoom: -2, maxZoom: 8 })
  })
})