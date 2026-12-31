import type { BasemapDefinition } from './basemaps'

export type WebBasemapTileOptions = {
  attribution: string
  maxZoom: number
  maxNativeZoom: number
  crossOrigin: boolean
  subdomains?: string | string[]
}

/** Leaflet ruft `_getSubdomain` immer auf — `subdomains: undefined` bricht Esri & Co. */
const DEFAULT_TILE_MAX_NATIVE = 19

export function webBasemapTileOptions(
  def: BasemapDefinition,
  mapMaxZoom: number,
): WebBasemapTileOptions {
  const maxNativeZoom = def.tileMaxNativeZoom ?? DEFAULT_TILE_MAX_NATIVE
  const options: WebBasemapTileOptions = {
    attribution: def.attribution,
    maxZoom: Math.max(mapMaxZoom, maxNativeZoom),
    maxNativeZoom,
    crossOrigin: true,
  }
  if (def.subdomains !== undefined) {
    options.subdomains = def.subdomains
  }
  return options
}