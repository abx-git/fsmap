export type CrsName = 'EPSG3857' | 'Simple'

/** `localTiles` = nur lokale XYZ-Kacheln (Legacy-Default ohne Feld). */
export type BasemapId =
  | 'none'
  | 'osm'
  | 'cartoLight'
  | 'cartoDark'
  | 'opentopomap'
  | 'esriImagery'
  | 'esriStreet'
  | 'localTiles'
  /** Eine Bilddatei im Workspace (nur CRS Simple). */
  | 'planImage'

export type LayerKind = 'polygon' | 'multipolygon' | 'point' | 'line'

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
  /** GeoPackage-Datei relativ zu `mapDir` (meist `data.gpkg`). */
  file: string
  /** Tabellenname in der GeoPackage-Datei; Standard: `id`. */
  table?: string
  type: LayerKind
  visible: boolean
  /** Optionales Präfix für neue Objekt-IDs; unabhängig von r-base. */
  idPrefix?: string
  /** @deprecated Alias für `idPrefix` (r-base-Kompatibilität). */
  rbasePrefix?: string
  styleField?: string
  styleMap?: Record<string, StyleRule>
  style?: StyleRule
}

/** Pfad relativ zu `mapDir`, Koordinaten [[y0,x0],[y1,x1]] in Simple-CRS (Lat=Y, Lng=X). */
export type PlanImageConfig = {
  file: string
  bounds?: [[number, number], [number, number]]
}

export type MapConfig = {
  version: number
  title: string
  /** Vektordaten (GeoPackage), relativ zu `mapDir`. */
  geopackage?: string
  crs: CrsName
  center: [number, number]
  initialZoom: number
  minZoom: number
  maxNativeZoom: number
  maxZoom: number
  tileFormat: string
  mapDir: string
  /** Hintergrundkarte; fehlt das Feld bei alten Dateien → nur `_map/tiles/`. */
  basemap: BasemapId
  /** Lokale XYZ-Kacheln aus `_map/tiles/` zusätzlich zur Basemap. */
  localTiles: boolean
  planImage?: PlanImageConfig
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
  folderName: string
  meta: FlatMeta
  /** Primär: GeoPackage-Attribute; optional zusätzlich r-base `meta.json`. */
  source: 'gpkg' | 'rbase' | 'gpkg+rbase'
  raw: Record<string, unknown>
  attachments: string[]
}

export type LoadedLayer = {
  config: MapLayerConfig
  geojson: GeoJSON.FeatureCollection
}

export type LoadedMap = {
  config: MapConfig
  /** Workspace-relativer Pfad zu `map.config.json`. */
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
