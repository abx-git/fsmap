import L from 'leaflet'

type EditableLayer = L.Layer & {
  editing?: L.Handler & { enable(): void; disable(): void; enabled?: () => boolean }
}

/** Layer (oder Kind-Layer bei GeoJSON-Gruppen) mit leaflet-draw-Bearbeitung. */
export function layersWithEditing(root: L.Layer): EditableLayer[] {
  if (root instanceof L.LayerGroup) {
    const out: EditableLayer[] = []
    root.eachLayer((child) => {
      out.push(...layersWithEditing(child))
    })
    return out
  }
  const candidate = root as EditableLayer
  return candidate.editing ? [candidate] : []
}

export function layerContainsRoot(root: L.Layer, candidate: L.Layer): boolean {
  if (root === candidate) return true
  if (root instanceof L.LayerGroup) {
    let found = false
    root.eachLayer((child) => {
      if (layerContainsRoot(child, candidate)) found = true
    })
    return found
  }
  return false
}

/** Aktiviert leaflet-draw-Geometriebearbeitung auf einem bereits gerenderten Layer. */
export function enableGeometryEditing(layer: L.Layer): (() => void) | null {
  const editable = layersWithEditing(layer)
  if (editable.length === 0) return null
  for (const part of editable) {
    part.editing!.enable()
  }
  return () => {
    for (const part of editable) {
      if (part.editing?.enabled?.()) part.editing.disable()
    }
  }
}