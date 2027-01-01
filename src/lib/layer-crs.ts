import type { CrsName, LoadedMap, MapLayerConfig } from '../types'

/** Projektion einer Ebene; fehlt sie in der Sidecar, gilt der Projekt-Standard. */
export function layerCrs(layer: MapLayerConfig, projectDefault: CrsName): CrsName {
  return layer.crs ?? projectDefault
}

/** Leaflet-Ansicht: aktive Ebene bestimmt die Projektion (sonst Projekt-Standard). */
export function mapViewCrs(loaded: LoadedMap, activeLayerId: string | null): CrsName {
  const fallback = loaded.config.crs
  if (!activeLayerId) return fallback
  const match = loaded.layers.find((entry) => entry.config.id === activeLayerId)
  if (!match) return fallback
  return layerCrs(match.config, fallback)
}