import type { PathOptions } from 'leaflet'
import type { DatasetRecord, MapLayerConfig, StyleRule } from '../types'
import { metaField } from './meta'

const DEFAULT_POLYGON: StyleRule = {
  color: '#0f766e',
  fillColor: '#0f766e',
  fillOpacity: 0.28,
  weight: 2,
}

const DEFAULT_POINT: StyleRule = {
  color: '#1d4ed8',
  fillColor: '#2563eb',
  fillOpacity: 0.9,
  weight: 2,
  radius: 8,
}

export function resolveStyle(
  layer: MapLayerConfig,
  feature: GeoJSON.Feature,
  record: DatasetRecord | undefined,
): StyleRule {
  const base = {
    ...(layer.type === 'point' ? DEFAULT_POINT : DEFAULT_POLYGON),
    ...(layer.style ?? {}),
  }
  const field = layer.styleField
  if (!field || !layer.styleMap) return base
  const fromMeta = metaField(record?.meta, field)
  const fromFeature =
    feature.properties && feature.properties[field] != null
      ? String(feature.properties[field])
      : ''
  const key = fromMeta || fromFeature
  const mapped = key ? layer.styleMap[key] : undefined
  if (!mapped) return base
  return {
    ...base,
    ...mapped,
    fillColor: mapped.fillColor ?? mapped.color ?? base.fillColor,
  }
}

export function toPathOptions(style: StyleRule): PathOptions {
  return {
    color: style.color,
    fillColor: style.fillColor ?? style.color,
    fillOpacity: style.fillOpacity,
    weight: style.weight ?? 2,
    opacity: style.opacity ?? 1,
  }
}
