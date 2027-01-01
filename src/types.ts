export type CrsName = 'EPSG3857' | 'Simple'

export type BasemapId =
  | 'none'
  | 'osm'
  | 'cartoLight'
  | 'cartoDark'
  | 'opentopomap'
  | 'esriImagery'
  | 'esriStreet'

export type LayerKind = 'mixed' | 'polygon' | 'multipolygon' | 'point' | 'line'

export type StyleRule = {
  color?: string
  fillColor?: string
  fillOpacity?: number
  weight?: number
  opacity?: number
  radius?: number
}

export type MapLayerConfig = {
  id: string
  label: string
  /** @internal immer die aktuelle GeoPackage-Datei. */
  file: string
  /** Tabellenname in der GeoPackage-Datei. */
  table?: string
  type: LayerKind
  visible: boolean
  /** Anzeige- und Geometrie-Kontext dieser Ebene (fehlt → Projekt-Standard `MapConfig.crs`). */
  crs?: CrsName
  /** Präfix für automatische Objekt-IDs (loc_id). */
  idPrefix?: string
  /** @deprecated Alias für `idPrefix` in alten map.config.json. */
  rbasePrefix?: string
  styleField?: string
  styleMap?: Record<string, StyleRule>
  style?: StyleRule
}

export type MapConfig = {
  version: 2
  title: string
  /** Standard-Projektion für neue Ebenen und Fallback, wenn eine Ebene kein `crs` hat. */
  crs: CrsName
  center: [number, number]
  initialZoom: number
  minZoom: number
  maxNativeZoom: number
  maxZoom: number
  tileFormat: string
  basemap: BasemapId
  /** Lokale XYZ-Kacheln (optional, siehe `tilesDir` oder verknüpftes Kachelverzeichnis). */
  localTiles: boolean
  /** Relativer Ordner neben der GeoPackage, Standard `tiles`. */
  tilesDir: string
  layers: MapLayerConfig[]
}

export type FlatMeta = Record<string, unknown> & {
  locId?: string
  bezeichnung?: string
  kategorie?: string
  status?: string
  kennzeichen?: string
  pruefdatum?: string
  notes?: string
}

export type DatasetRecord = {
  locId: string
  meta: FlatMeta
}

export type LoadedLayer = {
  config: MapLayerConfig
  geojson: GeoJSON.FeatureCollection
}

export type LoadedMap = {
  config: MapConfig
  /** Sidecar-Dateiname (z. B. `lageplan.fsmap.json`). */
  configPath: string
  layers: LoadedLayer[]
  records: Map<string, DatasetRecord>
  warnings: string[]
}

export type FeatureHit = {
  locId: string
  layerId: string
  layerLabel: string
  label: string
  kennzeichen: string
  bounds: [[number, number], [number, number]] | null
  latlng: [number, number] | null
}
