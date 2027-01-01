import { describe, expect, it } from 'vitest'
import {
  duplicateOffset,
  isPolygonGeometry,
  offsetGeometryForDuplicate,
  translateGeometry,
} from './geometry-ops'

describe('geometry-ops', () => {
  it('translates polygon rings', () => {
    const moved = translateGeometry(
      {
        type: 'Polygon',
        coordinates: [
          [
            [10, 53],
            [10.1, 53],
            [10.1, 53.1],
            [10, 53],
          ],
        ],
      },
      0.01,
      0.02,
    )
    expect(moved.type).toBe('Polygon')
    if (moved.type !== 'Polygon') return
    expect(moved.coordinates[0]?.[0]).toEqual([10.01, 53.02])
  })

  it('offsets a duplicate away from the original', () => {
    const original: GeoJSON.Polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [2, 0],
          [2, 2],
          [0, 0],
        ],
      ],
    }
    const copy = offsetGeometryForDuplicate(original)
    expect(copy.type).toBe('Polygon')
    if (copy.type !== 'Polygon') return
    expect(copy.coordinates[0]?.[0]?.[0]).toBeGreaterThan(0)
    expect(duplicateOffset(original).dLng).toBeGreaterThan(0)
    expect(isPolygonGeometry(original)).toBe(true)
    expect(isPolygonGeometry({ type: 'Point', coordinates: [0, 0] })).toBe(false)
  })
})
