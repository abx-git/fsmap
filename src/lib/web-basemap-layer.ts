import L from 'leaflet'
import { basemapDefinition } from './basemaps'
import type { BasemapId, CrsName } from '../types'
import { webBasemapTileOptions } from './web-basemap-tile-options'

export function addWebBasemapLayer(
  map: L.Map,
  basemap: BasemapId,
  crs: CrsName,
  maxZoom: number,
): L.TileLayer | null {
  const def = basemapDefinition(basemap)
  if (!def?.url || !def.crs.includes(crs)) return null
  const layer = L.tileLayer(def.url, webBasemapTileOptions(def, maxZoom))
  layer.addTo(map)
  return layer
}