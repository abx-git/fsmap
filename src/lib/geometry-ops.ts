type Position = GeoJSON.Position

function mapPosition(position: Position, dLng: number, dLat: number): Position {
  const next: Position = [position[0]! + dLng, position[1]! + dLat]
  if (position.length > 2) next.push(...position.slice(2))
  return next
}

function mapRing(ring: Position[], dLng: number, dLat: number): Position[] {
  return ring.map((position) => mapPosition(position, dLng, dLat))
}

/** Verschiebt jede Koordinate um denselben Delta-Wert (Länge/Breite bzw. Plan-Einheiten). */
export function translateGeometry(
  geometry: GeoJSON.Geometry,
  dLng: number,
  dLat: number,
): GeoJSON.Geometry {
  switch (geometry.type) {
    case 'Point':
      return { type: 'Point', coordinates: mapPosition(geometry.coordinates, dLng, dLat) }
    case 'MultiPoint':
      return {
        type: 'MultiPoint',
        coordinates: geometry.coordinates.map((position) => mapPosition(position, dLng, dLat)),
      }
    case 'LineString':
      return { type: 'LineString', coordinates: mapRing(geometry.coordinates, dLng, dLat) }
    case 'MultiLineString':
      return {
        type: 'MultiLineString',
        coordinates: geometry.coordinates.map((ring) => mapRing(ring, dLng, dLat)),
      }
    case 'Polygon':
      return {
        type: 'Polygon',
        coordinates: geometry.coordinates.map((ring) => mapRing(ring, dLng, dLat)),
      }
    case 'MultiPolygon':
      return {
        type: 'MultiPolygon',
        coordinates: geometry.coordinates.map((polygon) =>
          polygon.map((ring) => mapRing(ring, dLng, dLat)),
        ),
      }
    case 'GeometryCollection':
      return {
        type: 'GeometryCollection',
        geometries: geometry.geometries.map((child) => translateGeometry(child, dLng, dLat)),
      }
    default:
      return geometry
  }
}

function collectPositions(geometry: GeoJSON.Geometry, out: Position[]): void {
  switch (geometry.type) {
    case 'Point':
      out.push(geometry.coordinates)
      break
    case 'MultiPoint':
    case 'LineString':
      out.push(...geometry.coordinates)
      break
    case 'MultiLineString':
    case 'Polygon':
      for (const ring of geometry.coordinates) out.push(...ring)
      break
    case 'MultiPolygon':
      for (const polygon of geometry.coordinates) {
        for (const ring of polygon) out.push(...ring)
      }
      break
    case 'GeometryCollection':
      for (const child of geometry.geometries) collectPositions(child, out)
      break
  }
}

export function geometryBounds(geometry: GeoJSON.Geometry): {
  minLng: number
  minLat: number
  maxLng: number
  maxLat: number
} | null {
  const positions: Position[] = []
  collectPositions(geometry, positions)
  if (positions.length === 0) return null
  let minLng = Infinity
  let minLat = Infinity
  let maxLng = -Infinity
  let maxLat = -Infinity
  for (const [lng, lat] of positions) {
    if (lng == null || lat == null) continue
    minLng = Math.min(minLng, lng)
    minLat = Math.min(minLat, lat)
    maxLng = Math.max(maxLng, lng)
    maxLat = Math.max(maxLat, lat)
  }
  if (!Number.isFinite(minLng)) return null
  return { minLng, minLat, maxLng, maxLat }
}

/** Kleiner Versatz, damit die Kopie neben dem Original liegt. */
export function duplicateOffset(geometry: GeoJSON.Geometry): { dLng: number; dLat: number } {
  const bounds = geometryBounds(geometry)
  if (!bounds) return { dLng: 0.00008, dLat: 0.00008 }
  const width = Math.max(bounds.maxLng - bounds.minLng, 0)
  const height = Math.max(bounds.maxLat - bounds.minLat, 0)
  const span = Math.max(width, height)
  const delta = span > 0 ? span * 0.18 : 0.00008
  return { dLng: delta, dLat: delta }
}

export function offsetGeometryForDuplicate(geometry: GeoJSON.Geometry): GeoJSON.Geometry {
  const { dLng, dLat } = duplicateOffset(geometry)
  return translateGeometry(geometry, dLng, dLat)
}

export function isPolygonGeometry(geometry: GeoJSON.Geometry | null | undefined): boolean {
  return geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon'
}