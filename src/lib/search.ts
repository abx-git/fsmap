import type { DatasetRecord, FeatureHit, LoadedLayer } from '../types'
import { metaField, recordLabel } from './meta'

function walkCoords(coords: unknown, visit: (lon: number, lat: number) => void): void {
  if (!Array.isArray(coords) || coords.length === 0) return
  if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
    visit(coords[0], coords[1])
    return
  }
  for (const child of coords) walkCoords(child, visit)
}

export function featureLatLng(
  feature: GeoJSON.Feature,
): { latlng: [number, number] | null; bounds: [[number, number], [number, number]] | null } {
  const geometry = feature.geometry
  if (!geometry || geometry.type === 'GeometryCollection') {
    return { latlng: null, bounds: null }
  }
  let minLon = Infinity
  let minLat = Infinity
  let maxLon = -Infinity
  let maxLat = -Infinity
  let count = 0
  walkCoords('coordinates' in geometry ? geometry.coordinates : [], (lon, lat) => {
    minLon = Math.min(minLon, lon)
    minLat = Math.min(minLat, lat)
    maxLon = Math.max(maxLon, lon)
    maxLat = Math.max(maxLat, lat)
    count += 1
  })
  if (!count) return { latlng: null, bounds: null }
  return {
    latlng: [(minLat + maxLat) / 2, (minLon + maxLon) / 2],
    bounds: [
      [minLat, minLon],
      [maxLat, maxLon],
    ],
  }
}

export function collectHits(
  layers: LoadedLayer[],
  records: Map<string, DatasetRecord>,
): FeatureHit[] {
  const hits: FeatureHit[] = []
  for (const layer of layers) {
    for (const feature of layer.geojson.features) {
      const locId =
        feature.properties && typeof feature.properties.locId === 'string'
          ? feature.properties.locId.trim()
          : ''
      if (!locId) continue
      const record = records.get(locId)
      const { latlng, bounds } = featureLatLng(feature)
      hits.push({
        locId,
        layerId: layer.config.id,
        layerLabel: layer.config.label,
        label: recordLabel(record, locId),
        kennzeichen: record ? metaField(record.meta, 'kennzeichen') : '',
        bounds,
        latlng,
      })
    }
  }
  return hits
}

export function filterHits(hits: FeatureHit[], query: string): FeatureHit[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return hits.filter((hit) => {
    const hay = `${hit.locId} ${hit.label} ${hit.kennzeichen} ${hit.layerLabel}`.toLowerCase()
    return hay.includes(q)
  })
}
