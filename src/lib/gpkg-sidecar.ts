import type { MapLayerConfig } from '../types'
import { DEFAULT_GPKG_FILE } from './gpkg/fsmap-gpkg'

/** Sidecar zu `lageplan.gpkg` → `lageplan.fsmap.json`. */
export function sidecarNameForGpkg(gpkgFileName: string): string {
  const name = gpkgFileName.trim() || DEFAULT_GPKG_FILE
  const base = name.replace(/\.gpkg$/i, '')
  return `${base}.fsmap.json`
}

export function gpkgNameFromSidecar(sidecarName: string): string | null {
  const norm = sidecarName.trim()
  if (!norm.toLowerCase().endsWith('.fsmap.json')) return null
  const base = norm.slice(0, -'.fsmap.json'.length)
  if (!base) return null
  return `${base}.gpkg`
}

export function isFsmapSidecarPath(path: string): boolean {
  return path.replace(/\\/g, '/').toLowerCase().endsWith('.fsmap.json')
}

/** Nach Migration: Ebenen leben nur noch in der GeoPackage-Datei. */
export function normalizeLayerForGpkg(layer: MapLayerConfig, index: number): MapLayerConfig {
  const id = layer.id.trim() || `layer-${index + 1}`
  const table =
    layer.table?.trim() ||
    id.replace(/[^a-zA-Z0-9_]/g, '_').replace(/^([0-9])/, '_$1') ||
    'features'
  return {
    ...layer,
    id,
    table,
    file: DEFAULT_GPKG_FILE,
  }
}