import L from 'leaflet'

type VertexEditHandler = {
  _latlngs: unknown
  updateMarkers: () => void
}

type PolyEditHandler = L.Handler & {
  enable(): void
  disable(): void
  enabled?: () => boolean
  latlngs?: unknown[]
  updateMarkers?: () => void
  _verticesHandlers?: VertexEditHandler[]
}

type EditableLayer = L.Layer & {
  editing?: PolyEditHandler
  _latlngs?: unknown
  _holes?: unknown[]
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

function editLatLngsFor(poly: EditableLayer): unknown[] {
  const latlngs: unknown[] = [poly._latlngs]
  if (poly._holes) latlngs.push(...poly._holes)
  return latlngs
}

/**
 * leaflet-draw merkt sich die LatLng-Liste vom Einschalten der Bearbeitung.
 * `setLatLngs` ersetzt diese Liste, deshalb müssen die Marker neu gebunden werden.
 */
export function syncEditingMarkers(root: L.Layer): void {
  for (const part of layersWithEditing(root)) {
    const editing = part.editing
    if (!editing?.enabled?.()) continue
    const latlngs = editLatLngsFor(part)
    editing.latlngs = latlngs
    const handlers = editing._verticesHandlers
    if (handlers?.length) {
      for (let i = 0; i < handlers.length; i += 1) {
        const handler = handlers[i]
        if (!handler) continue
        handler._latlngs = latlngs[i]
        handler.updateMarkers()
      }
    } else {
      editing.updateMarkers?.()
    }
  }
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