/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest'
import L from 'leaflet'
import 'leaflet-draw'
import { geoJsonFromLeafletLayer } from './map-geometry'
import { enableGeometryEditing, layersWithEditing, syncEditingMarkers } from './map-layer-edit'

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

  it('moves edit markers with the polygon after setLatLngs', () => {
    const container = document.createElement('div')
    container.style.width = '400px'
    container.style.height = '300px'
    document.body.appendChild(container)
    const map = L.map(container, { crs: L.CRS.Simple, minZoom: -2 })
    map.setView([1, 1], 2)
    const polygon = L.polygon([
      [0, 0],
      [0, 2],
      [2, 2],
      [2, 0],
    ]).addTo(map)

    const disable = enableGeometryEditing(polygon)
    expect(disable).not.toBeNull()

    const markerLatLngs = () => {
      const points: Array<[number, number]> = []
      map.eachLayer((layer) => {
        if (layer instanceof L.Marker) {
          const ll = layer.getLatLng()
          points.push([ll.lat, ll.lng])
        }
      })
      return points
    }

    polygon.setLatLngs([
      [
        [10, 10],
        [10, 12],
        [12, 12],
        [12, 10],
      ],
    ])
    expect(markerLatLngs().some(([lat]) => lat < 5)).toBe(true)

    syncEditingMarkers(polygon)
    const moved = markerLatLngs()
    expect(moved.length).toBeGreaterThan(0)
    expect(moved.every(([lat, lng]) => lat >= 10 && lng >= 10)).toBe(true)

    disable?.()
    map.remove()
    container.remove()
  })
})