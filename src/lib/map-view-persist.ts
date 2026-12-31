export type SavedMapView = {
  lat: number
  lng: number
  zoom: number
}

export function workspaceMapEpoch(fsName: string, crs: string): string {
  return `${fsName}\0${crs}`
}

export function savedViewFromMap(map: {
  getCenter(): { lat: number; lng: number }
  getZoom(): number
}): SavedMapView {
  const center = map.getCenter()
  return { lat: center.lat, lng: center.lng, zoom: map.getZoom() }
}

export function applySavedMapView(
  map: { setView(center: [number, number], zoom: number, options?: { animate?: boolean }): void },
  view: SavedMapView,
): void {
  map.setView([view.lat, view.lng], view.zoom, { animate: false })
}