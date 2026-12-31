import type { MapConfig } from '../types'

/** Rauszoomen mit Web-Basemap (Überland). */
export const WEB_BASEMAP_MIN_ZOOM = 2
/** Reinzoomen über Kachel-Native hinaus (skalierte Tiles). */
export const WEB_BASEMAP_MAX_ZOOM_FLOOR = 22

export function mapZoomLimitsForView(
  config: Pick<MapConfig, 'crs' | 'minZoom' | 'maxZoom'>,
  useWebBasemap: boolean,
): { minZoom: number; maxZoom: number } {
  if (!useWebBasemap || config.crs !== 'EPSG3857') {
    return { minZoom: config.minZoom, maxZoom: config.maxZoom }
  }
  return {
    minZoom: Math.min(config.minZoom, WEB_BASEMAP_MIN_ZOOM),
    maxZoom: Math.max(config.maxZoom, WEB_BASEMAP_MAX_ZOOM_FLOOR),
  }
}