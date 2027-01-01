import type { CrsName } from '../types'

export type MeasurePoint = { lat: number; lng: number }

const EARTH_RADIUS_M = 6371008.8

function toRad(deg: number): number {
  return (deg * Math.PI) / 180
}

export function distanceBetween(a: MeasurePoint, b: MeasurePoint, crs: CrsName): number {
  if (crs === 'Simple') {
    const dx = b.lng - a.lng
    const dy = b.lat - a.lat
    return Math.hypot(dx, dy)
  }
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function pathLength(points: MeasurePoint[], crs: CrsName): number {
  let total = 0
  for (let i = 1; i < points.length; i += 1) {
    total += distanceBetween(points[i - 1]!, points[i]!, crs)
  }
  return total
}

function planarRingArea(points: MeasurePoint[]): number {
  if (points.length < 3) return 0
  let sum = 0
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]!
    const b = points[(i + 1) % points.length]!
    sum += a.lng * b.lat - b.lng * a.lat
  }
  return Math.abs(sum) / 2
}

/** Sphärische Polygonfläche (WGS84-Näherung), Ergebnis in m². */
function geodesicRingArea(points: MeasurePoint[]): number {
  if (points.length < 3) return 0
  let area = 0
  for (let i = 0; i < points.length; i += 1) {
    const p1 = points[i]!
    const p2 = points[(i + 1) % points.length]!
    area +=
      toRad(p2.lng - p1.lng) * (2 + Math.sin(toRad(p1.lat)) + Math.sin(toRad(p2.lat)))
  }
  return Math.abs((area * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2)
}

export function polygonArea(points: MeasurePoint[], crs: CrsName): number {
  return crs === 'Simple' ? planarRingArea(points) : geodesicRingArea(points)
}

function formatNumber(value: number, digits: number): string {
  return value.toLocaleString('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function formatDistance(value: number, crs: CrsName): string {
  if (crs === 'Simple') {
    return `${formatNumber(value, value >= 100 ? 0 : 1)} px`
  }
  if (value < 1000) return `${formatNumber(value, value < 10 ? 2 : 1)} m`
  return `${formatNumber(value / 1000, 2)} km`
}

export function formatArea(value: number, crs: CrsName): string {
  if (crs === 'Simple') {
    return `${formatNumber(value, value >= 100 ? 0 : 1)} px²`
  }
  if (value < 10_000) return `${formatNumber(value, value < 10 ? 1 : 0)} m²`
  return `${formatNumber(value / 10_000, 2)} ha`
}