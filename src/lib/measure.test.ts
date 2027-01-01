import { describe, expect, it } from 'vitest'
import { formatArea, formatDistance, pathLength, polygonArea } from './measure'

describe('measure', () => {
  it('measures planar length and area in Simple CRS', () => {
    const length = pathLength(
      [
        { lat: 0, lng: 0 },
        { lat: 0, lng: 3 },
        { lat: 4, lng: 3 },
      ],
      'Simple',
    )
    expect(length).toBeCloseTo(7, 6)
    const area = polygonArea(
      [
        { lat: 0, lng: 0 },
        { lat: 0, lng: 4 },
        { lat: 3, lng: 4 },
        { lat: 3, lng: 0 },
      ],
      'Simple',
    )
    expect(area).toBeCloseTo(12, 6)
    expect(formatDistance(7, 'Simple')).toContain('px')
    expect(formatArea(12, 'Simple')).toContain('px²')
  })

  it('measures roughly one degree of latitude as ~111 km', () => {
    const length = pathLength(
      [
        { lat: 0, lng: 0 },
        { lat: 1, lng: 0 },
      ],
      'EPSG3857',
    )
    expect(length).toBeGreaterThan(110_000)
    expect(length).toBeLessThan(112_000)
    expect(formatDistance(length, 'EPSG3857')).toContain('km')
  })
})
