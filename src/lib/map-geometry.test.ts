/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest'
import L from 'leaflet'
import 'leaflet-draw'
import { geoJsonFromLeafletLayer } from './map-geometry'
import { enableGeometryEditing, layersWithEditing } from './map-layer-edit'

describe('map geometry editing helpers', () => {
  it('geoJsonFromLeafletLayer round-trips polygon and line', () => {
    const polygon = L.polygon([
      [0, 0],
      [0, 1],
      [1, 1],
    ])
    const geometry = geoJsonFromLeafletLayer(polygon)
    expect(geometry?.type).toBe('Polygon')

    const line = L.polyline([
      [2, 2],
      [3, 3],
    ])
    expect(geoJsonFromLeafletLayer(line)?.type).toBe('LineString')
  })

  it('layersWithEditing finds children in a feature group', () => {
    const group = L.layerGroup()
    const poly = L.polygon([
      [0, 0],
      [1, 0],
      [1, 1],
    ])
    group.addLayer(poly)
    expect(layersWithEditing(group).length).toBeGreaterThan(0)
    const disable = enableGeometryEditing(group)
    expect(disable).not.toBeNull()
    disable?.()
  })
})