import type { BasemapId, CrsName } from '../types'

export type BasemapDefinition = {
  id: BasemapId
  label: string
  url: string
  attribution: string
  crs: CrsName[]
  subdomains?: string | string[]
  /** Höchste Zoomstufe mit echten Kacheln vom Dienst. */
  tileMaxNativeZoom?: number
}

export const BASEMAP_DEFINITIONS: BasemapDefinition[] = [
  {
    id: 'localTiles',
    label: 'Nur lokale Kacheln',
    url: '',
    attribution: '',
    crs: ['EPSG3857', 'Simple'],
  },
  {
    id: 'planImage',
    label: 'Plan-Bild (eine Datei)',
    url: '',
    attribution: '',
    crs: ['Simple'],
  },
  {
    id: 'none',
    label: 'Ohne Hintergrund',
    url: '',
    attribution: '',
    crs: ['EPSG3857', 'Simple'],
  },
  {
    id: 'osm',
    label: 'OpenStreetMap',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    crs: ['EPSG3857'],
    subdomains: 'abc',
    tileMaxNativeZoom: 19,
  },
  {
    id: 'cartoLight',
    label: 'Carto Positron (hell)',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
    crs: ['EPSG3857'],
    subdomains: 'abcd',
    tileMaxNativeZoom: 20,
  },
  {
    id: 'cartoDark',
    label: 'Carto Dark Matter',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
    crs: ['EPSG3857'],
    subdomains: 'abcd',
    tileMaxNativeZoom: 20,
  },
  {
    id: 'opentopomap',
    label: 'OpenTopoMap',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; OpenStreetMap &copy; <a href="https://opentopomap.org">OpenTopoMap</a>',
    crs: ['EPSG3857'],
    subdomains: 'abc',
    tileMaxNativeZoom: 17,
  },
  {
    id: 'esriImagery',
    label: 'Esri Weltbild (Satellit)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    crs: ['EPSG3857'],
    tileMaxNativeZoom: 19,
  },
  {
    id: 'esriStreet',
    label: 'Esri Straßenkarte',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    crs: ['EPSG3857'],
    tileMaxNativeZoom: 19,
  },
]

export function basemapDefinition(id: BasemapId): BasemapDefinition | undefined {
  return BASEMAP_DEFINITIONS.find((d) => d.id === id)
}

export function defaultBasemapForCrs(crs: CrsName): BasemapId {
  return crs === 'Simple' ? 'none' : 'osm'
}

/** Basemap-Auswahl in der UI: OpenStreetMap zuerst bei Geokoordinaten. */
export function basemapIdsForCrs(crs: CrsName): BasemapId[] {
  const ids = BASEMAP_DEFINITIONS.filter((d) => d.crs.includes(crs)).map((d) => d.id)
  if (crs !== 'EPSG3857') return ids
  const withoutOsm = ids.filter((id) => id !== 'osm')
  return ['osm', ...withoutOsm]
}

/** Projekte ohne `basemap`/`localTiles` (vor Basemap-Feld). */
export function usesLegacyLocalTilesOnly(raw: Record<string, unknown>): boolean {
  return raw.basemap === undefined && raw.localTiles === undefined
}