import type { BasemapDefinition } from './basemaps'

export type WebBasemapTileOptions = {
  attribution: string
  maxZoom: number
  maxNativeZoom: number
  crossOrigin: boolean | string
  subdomains?: string | string[]
}

/** Leaflet ruft `_getSubdomain` immer auf — `subdomains: undefined` bricht Esri & Co. */
export function webBasemapTileOptions(
  def: BasemapDefinition,
  maxZoom: number,
): WebBasemapTileOptions {
  const options: WebBasemapTileOptions = {
    attribution: def.attribution,
    maxZoom,
    maxNativeZoom: maxZoom,
    crossOrigin: true,
  }
  if (def.subdomains !== undefined) {
    options.subdomains = def.subdomains
  }
  return options
}