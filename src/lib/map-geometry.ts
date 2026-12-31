import L from 'leaflet'

export function geoJsonFromLeafletLayer(layer: L.Layer): GeoJSON.Geometry | null {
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
    return { type: 'Polygon', coordinates: [ring] }
  }
  return null
}