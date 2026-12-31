import L from 'leaflet'

function polygonCoordinatesFromLatLngs(latlngs: L.LatLng[] | L.LatLng[][]): [number, number][] {
  const ring = (
    Array.isArray(latlngs[0]) ? (latlngs[0] as L.LatLng[]) : (latlngs as L.LatLng[])
  ).map((ll) => [ll.lng, ll.lat] as [number, number])
  if (ring.length > 2) {
    const first = ring[0]
    const last = ring[ring.length - 1]
    if (first && last && (first[0] !== last[0] || first[1] !== last[1])) {
      ring.push([first[0], first[1]])
    }
  }
  return ring
}

export function geoJsonFromLeafletLayer(layer: L.Layer): GeoJSON.Geometry | null {
  if (layer instanceof L.LayerGroup) {
    const polygons: GeoJSON.Polygon['coordinates'][] = []
    const lines: GeoJSON.LineString['coordinates'][] = []
    let point: GeoJSON.Point['coordinates'] | null = null

    layer.eachLayer((child) => {
      const geometry = geoJsonFromLeafletLayer(child)
      if (!geometry) return
      if (geometry.type === 'Polygon') polygons.push(geometry.coordinates)
      else if (geometry.type === 'LineString') lines.push(geometry.coordinates)
      else if (geometry.type === 'Point') point = geometry.coordinates
    })

    if (polygons.length > 1) {
      return {
        type: 'MultiPolygon',
        coordinates: polygons,
      }
    }
    if (polygons.length === 1) return { type: 'Polygon', coordinates: polygons[0]! }
    if (lines.length > 1) {
      return { type: 'MultiLineString', coordinates: lines }
    }
    if (lines.length === 1) return { type: 'LineString', coordinates: lines[0]! }
    if (point) return { type: 'Point', coordinates: point }
    return null
  }
  if (layer instanceof L.CircleMarker) {
    const { lat, lng } = layer.getLatLng()
    return { type: 'Point', coordinates: [lng, lat] }
  }
  if (layer instanceof L.Marker) {
    const { lat, lng } = layer.getLatLng()
    return { type: 'Point', coordinates: [lng, lat] }
  }
  if (layer instanceof L.Polyline && !(layer instanceof L.Polygon)) {
    const latlngs = layer.getLatLngs() as L.LatLng[]
    return {
      type: 'LineString',
      coordinates: latlngs.map((ll) => [ll.lng, ll.lat]),
    }
  }
  if (layer instanceof L.Polygon) {
    const latlngs = layer.getLatLngs() as L.LatLng[] | L.LatLng[][]
    const ring = polygonCoordinatesFromLatLngs(latlngs)
    return { type: 'Polygon', coordinates: [ring] }
  }
  return null
}