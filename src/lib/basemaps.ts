import type { BasemapId, CrsName } from '../types'

export type BasemapDefinition = {
  id: BasemapId
  label: string
  url: string
  attribution: string
  crs: CrsName[]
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
  },
  {
    id: 'cartoLight',
    label: 'Carto Positron',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
    crs: ['EPSG3857'],
  },
  {
    id: 'cartoDark',
    label: 'Carto Dark Matter',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
    crs: ['EPSG3857'],
  },
]

export function basemapDefinition(id: BasemapId): BasemapDefinition | undefined {
  return BASEMAP_DEFINITIONS.find((d) => d.id === id)
}

export function defaultBasemapForCrs(crs: CrsName): BasemapId {
  return crs === 'Simple' ? 'none' : 'osm'
}

/** Alte Projekte ohne `basemap`: weiterhin nur lokale Kacheln. */
export function usesLegacyLocalTilesOnly(raw: Record<string, unknown>): boolean {
  return raw.basemap === undefined && raw.localTiles === undefined
}