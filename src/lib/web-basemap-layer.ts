import L from 'leaflet'
import { basemapDefinition } from './basemaps'
import type { BasemapId, CrsName } from '../types'

export function addWebBasemapLayer(
  map: L.Map,
  basemap: BasemapId,
  crs: CrsName,
  maxZoom: number,
): L.TileLayer | null {
  const def = basemapDefinition(basemap)
  if (!def?.url || !def.crs.includes(crs)) return null
  const layer = L.tileLayer(def.url, {
    attribution: def.attribution,
    maxZoom,
    maxNativeZoom: maxZoom,
    subdomains: def.subdomains,
    crossOrigin: true,
  })
  layer.addTo(map)
  return layer
}