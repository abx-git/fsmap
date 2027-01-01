import type { BasemapId, CrsName } from '../types'

export const CRS_OPTIONS: { id: CrsName; label: string; hint: string }[] = [
  {
    id: 'EPSG3857',
    label: 'Geokoordinaten (GPS)',
    hint: 'Web-Basemaps und übliche Geodaten.',
  },
  {
    id: 'Simple',
    label: 'Einfach (Pixel)',
    hint: 'Lokale Pläne ohne GPS — passend zu eigenen Kacheln oder leerem Hintergrund.',
  },
]

export function basemapAfterCrsChange(
  nextCrs: CrsName,
  currentBasemap: BasemapId,
  currentLocalTiles: boolean,
): { basemap: BasemapId; localTiles: boolean } {
  if (nextCrs === 'Simple') {
    if (currentBasemap !== 'none' && currentBasemap !== 'osm') {
      return { basemap: 'none', localTiles: currentLocalTiles }
    }
    return { basemap: 'none', localTiles: currentLocalTiles }
  }
  if (currentBasemap === 'none') {
    return { basemap: 'osm', localTiles: currentLocalTiles }
  }
  return { basemap: currentBasemap, localTiles: currentLocalTiles }
}