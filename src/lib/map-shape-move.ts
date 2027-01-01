import L from 'leaflet'
import { syncEditingMarkers } from './map-layer-edit'

type LatLngSnapshot = {
  layer: L.Polygon | L.Polyline
  latlngs: L.LatLng[] | L.LatLng[][] | L.LatLng[][][]
}

function collectPathLayers(root: L.Layer): Array<L.Polygon | L.Polyline> {
  if (root instanceof L.Polygon || root instanceof L.Polyline) return [root]
  if (root instanceof L.LayerGroup) {
    const out: Array<L.Polygon | L.Polyline> = []
    root.eachLayer((child) => {
      out.push(...collectPathLayers(child))
    })
    return out
  }
  return []
}

function cloneLatLngs(latlngs: L.LatLng[] | L.LatLng[][] | L.LatLng[][][]): typeof latlngs {
  if (latlngs.length === 0) return latlngs
  const first = latlngs[0]
  if (first instanceof L.LatLng) {
    return (latlngs as L.LatLng[]).map((ll) => L.latLng(ll.lat, ll.lng))
  }
  return (latlngs as Array<L.LatLng[] | L.LatLng[][]>).map((child) =>
    cloneLatLngs(child as L.LatLng[] | L.LatLng[][]),
  ) as typeof latlngs
}

function translateLatLngs(
  latlngs: L.LatLng[] | L.LatLng[][] | L.LatLng[][][],
  dLat: number,
  dLng: number,
): L.LatLng[] | L.LatLng[][] | L.LatLng[][][] {
  if (latlngs.length === 0) return latlngs
  const first = latlngs[0]
  if (first instanceof L.LatLng) {
    return (latlngs as L.LatLng[]).map((ll) => L.latLng(ll.lat + dLat, ll.lng + dLng))
  }
  return (latlngs as Array<L.LatLng[] | L.LatLng[][]>).map((child) =>
    translateLatLngs(child as L.LatLng[] | L.LatLng[][], dLat, dLng),
  ) as typeof latlngs
}

/**
 * Ziehen der Fläche verschiebt das ganze Polygon/die Linie.
 * Vertex-Bearbeitung bleibt über die leaflet-draw-Marker möglich.
 */
export function enableShapeTranslate(
  map: L.Map,
  root: L.Layer,
  onMoved: () => void,
): (() => void) | null {
  const paths = collectPathLayers(root)
  if (paths.length === 0) return null

  let dragging = false
  let start: L.LatLng | null = null
  let snapshots: LatLngSnapshot[] = []

  const onMouseMove = (event: L.LeafletMouseEvent) => {
    if (!dragging || !start) return
    const dLat = event.latlng.lat - start.lat
    const dLng = event.latlng.lng - start.lng
    for (const snap of snapshots) {
      snap.layer.setLatLngs(translateLatLngs(snap.latlngs, dLat, dLng) as L.LatLngExpression[])
    }
    syncEditingMarkers(root)
  }

  const stopDrag = (save: boolean) => {
    if (!dragging) return
    dragging = false
    start = null
    snapshots = []
    map.off('mousemove', onMouseMove)
    map.off('mouseup', onMouseUp)
    map.dragging.enable()
    if (save) onMoved()
  }

  const onMouseUp = () => {
    stopDrag(true)
  }

  const onMouseDown = (event: L.LeafletMouseEvent) => {
    if (event.originalEvent.button !== 0) return
    L.DomEvent.stop(event.originalEvent)
    dragging = true
    start = event.latlng
    snapshots = paths.map((layer) => ({
      layer,
      latlngs: cloneLatLngs(layer.getLatLngs() as L.LatLng[] | L.LatLng[][] | L.LatLng[][][]),
    }))
    map.dragging.disable()
    map.on('mousemove', onMouseMove)
    map.on('mouseup', onMouseUp)
  }

  for (const path of paths) {
    path.on('mousedown', onMouseDown)
    const el = path.getElement()
    if (el instanceof HTMLElement || el instanceof SVGElement) {
      el.classList.add('fsmap-shape-movable')
    }
  }

  return () => {
    stopDrag(false)
    for (const path of paths) {
      path.off('mousedown', onMouseDown)
      const el = path.getElement()
      if (el instanceof HTMLElement || el instanceof SVGElement) {
        el.classList.remove('fsmap-shape-movable')
      }
    }
  }
}