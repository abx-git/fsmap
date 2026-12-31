import L from 'leaflet'

/** Aktiviert leaflet-draw-Geometriebearbeitung auf einem bereits gerenderten Layer. */
export function enableGeometryEditing(layer: L.Layer): (() => void) | null {
  const candidate = layer as L.Layer & {
    editing?: L.Handler & { enable(): void; disable(): void; enabled?: () => boolean }
  }
  if (!candidate.editing) return null
  candidate.editing.enable()
  return () => {
    if (candidate.editing?.enabled?.()) candidate.editing.disable()
  }
}