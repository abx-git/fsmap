import type { BasemapId, CrsName } from '../types'
import { defaultBasemapForCrs } from './basemaps'

/** Basemap-Felder nach Projektionswechsel (Koordinaten in GeoJSON bleiben unverändert). */
export function basemapAfterCrsChange(
  nextCrs: CrsName,
  currentBasemap: BasemapId,
  currentLocalTiles: boolean,
): { basemap: BasemapId; localTiles: boolean } {
  if (nextCrs === 'Simple') {
    if (currentBasemap === 'planImage') {
      return { basemap: 'planImage', localTiles: false }
    }
    if (currentBasemap === 'localTiles' || (currentLocalTiles && currentBasemap !== 'none')) {
      return { basemap: 'localTiles', localTiles: true }
    }
    return { basemap: 'none', localTiles: false }
  }

  if (currentBasemap === 'planImage') {
    return { basemap: 'osm', localTiles: false }
  }

  if (currentBasemap === 'localTiles') {
    return { basemap: 'osm', localTiles: true }
  }
  if (currentBasemap === 'none') {
    return {
      basemap: defaultBasemapForCrs('EPSG3857'),
      localTiles: currentLocalTiles,
    }
  }
  return { basemap: currentBasemap, localTiles: currentLocalTiles }
}

export const CRS_OPTIONS: { id: CrsName; label: string; hint: string }[] = [
  {
    id: 'EPSG3857',
    label: 'Geografisch (EPSG:3857)',
    hint: 'GPS · OpenStreetMap und andere Web-Basemaps',
  },
  {
    id: 'Simple',
    label: 'Plan / Pixel (Simple)',
    hint: 'Lokale Maßeinheit · nur lokale Kacheln oder ohne Hintergrund',
  },
]