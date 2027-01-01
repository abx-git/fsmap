import { locIdFromProperties } from './gpkg/fsmap-meta'
import type { DatasetRecord, LoadedLayer } from '../types'
import { recordLabel } from './meta'

export const FSMAP_INIT_LOC = '__fsmap_init__'

const locCollator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' })

export function locIdsInLayer(layer: LoadedLayer): string[] {
  const ids = new Set<string>()
  for (const feature of layer.geojson.features) {
    const locId = locIdFromProperties(feature.properties)?.trim()
    if (!locId || locId === FSMAP_INIT_LOC) continue
    ids.add(locId)
  }
  return [...ids].sort((a, b) => locCollator.compare(a, b))
}

export function neighborLocId(
  orderedIds: readonly string[],
  current: string | null | undefined,
  delta: -1 | 1,
): string | null {
  if (orderedIds.length === 0) return null
  const idx = current ? orderedIds.indexOf(current) : -1
  if (idx === -1) {
    return delta > 0 ? orderedIds[0] : orderedIds[orderedIds.length - 1]
  }
  const next = (idx + delta + orderedIds.length) % orderedIds.length
  return orderedIds[next] ?? null
}

export function objectListIndex(
  orderedIds: readonly string[],
  current: string | null | undefined,
): number {
  if (!current) return -1
  return orderedIds.indexOf(current)
}

export function layerObjectRowLabel(
  locId: string,
  records: Map<string, DatasetRecord>,
): string {
  return recordLabel(records.get(locId), locId)
}