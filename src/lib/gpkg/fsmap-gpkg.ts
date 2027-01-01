import { BoundingBox, GeoPackageAPI } from '@ngageoint/geopackage'
import type { GeoPackage } from '@ngageoint/geopackage'
import type { CrsName, FlatMeta, LayerKind } from '../../types'

export type { GeoPackage }
import {
  bindableString,
  featureWithLocIdAlias,
  locIdFromProperties,
  metaFromFeatureProperties,
  propertiesForFeatureTable,
  propertiesForGpkgInsert,
  sanitizeGpkgTableName,
} from './fsmap-meta'
import { copyBytes, looksLikeGeoPackage } from './gpkg-bytes'
import { installSqlJsBindGuard } from './gpkg-sql-bind-guard'
import { loadEmptyGeoPackageTemplateForOpen } from './empty-template'

const WORLD_BBOX = new BoundingBox(-180, 180, -90, 90)

export const DEFAULT_GPKG_FILE = 'data.gpkg'

const INIT_LOC = '__fsmap_init__'

function placeholderGeometry(kind: LayerKind): GeoJSON.Geometry {
  switch (kind) {
    case 'line':
      return {
        type: 'LineString',
        coordinates: [
          [0, 0],
          [0.00001, 0],
        ],
      }
    case 'point':
      return { type: 'Point', coordinates: [0, 0] }
    case 'multipolygon':
      return {
        type: 'MultiPolygon',
        coordinates: [
          [
            [
              [0, 0],
              [0.00001, 0],
              [0.00001, 0.00001],
              [0, 0],
            ],
          ],
        ],
      }
    case 'polygon':
    default:
      return {
        type: 'Polygon',
        coordinates: [
          [
            [0, 0],
            [0.00001, 0],
            [0.00001, 0.00001],
            [0, 0],
          ],
        ],
      }
  }
}

export async function openGeoPackageBytes(bytes: Uint8Array | null): Promise<GeoPackage> {
  if (!bytes?.byteLength) {
    bytes = await loadEmptyGeoPackageTemplateForOpen()
  } else {
    bytes = copyBytes(bytes)
  }
  if (!looksLikeGeoPackage(bytes)) {
    throw new Error(
      'Ungültige GeoPackage (fehlendes OGC-Schema). Beim Anlegen erneut versuchen oder andere Datei wählen.',
    )
  }
  try {
    const gp = await GeoPackageAPI.open(bytes)
    installSqlJsBindGuard(gp)
    return gp
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (/gpkg_geometry_columns|Unable to open GeoPackage/i.test(msg)) {
      throw new Error(
        'Die Datei ist keine gültige GeoPackage (z. B. leere oder alte Datei). Bitte neu anlegen.',
        { cause: err },
      )
    }
    throw err
  }
}

export async function exportGeoPackageBytes(gp: GeoPackage): Promise<Uint8Array> {
  const out = await gp.export()
  if (out instanceof Uint8Array) return out
  if (out instanceof ArrayBuffer) return new Uint8Array(out)
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(out)) {
    return new Uint8Array(out)
  }
  throw new Error('GeoPackage-Export lieferte kein Byte-Array.')
}

function tableExists(gp: GeoPackage, tableName: string): boolean {
  return gp.getFeatureTables().includes(tableName)
}

export async function ensureFeatureTable(
  gp: GeoPackage,
  tableName: string,
  kind: LayerKind,
  _crs: CrsName,
): Promise<void> {
  if (tableExists(gp, tableName)) return
  const seed = featureForInsert(INIT_LOC, placeholderGeometry(kind))
  await gp.addGeoJSONFeaturesToGeoPackage([seed], tableName, true)
}

export function readFeatureCollection(gp: GeoPackage, tableName: string): GeoJSON.FeatureCollection {
  if (!tableExists(gp, tableName)) {
    return { type: 'FeatureCollection', features: [] }
  }
  const features = gp
    .queryForGeoJSONFeaturesInTable(tableName, WORLD_BBOX)
    .map(featureWithLocIdAlias)
  return { type: 'FeatureCollection', features }
}

type FeatureDao = ReturnType<GeoPackage['getFeatureDao']>
type FeatureRow = ReturnType<FeatureDao['newRow']>

function daoAttributeContext(dao: FeatureDao): {
  names: string[]
  skip: ReadonlySet<string>
} {
  const table = dao.getFeatureTable()
  const geomCol = dao.geometryColumns?.column_name ?? 'geom'
  const pk = table.getPkColumn()?.getName()
  const skip = new Set<string>([geomCol])
  if (pk) skip.add(pk)
  const names = table.getUserColumns().getColumns().map((c) => c.getName())
  return { names, skip }
}

function attributeColumnSet(dao: FeatureDao): ReadonlySet<string> {
  const ctx = daoAttributeContext(dao)
  return new Set(ctx.names.filter((name) => !ctx.skip.has(name)))
}

/**
 * GeoPackage `create()` bindet alle `columnNames` inkl. PK — Auto-`fid` bleibt sonst `undefined`.
 */
function prefillRowForSqlBind(row: FeatureRow, dao: FeatureDao): void {
  const ctx = daoAttributeContext(dao)
  const geomCol = dao.geometryColumns?.column_name ?? 'geom'
  for (const name of row.columnNames) {
    if (row.toDatabaseValue(name) !== undefined) continue
    const column = row.getColumnWithColumnName(name)
    if (!column) continue
    if (name === geomCol) {
      throw new Error('Geometrie konnte nicht in die GeoPackage geschrieben werden.')
    }
    if (column.isPrimaryKey() && column.isAutoincrement()) {
      row.setValueWithColumnName(name, null)
      continue
    }
    if (ctx.skip.has(name)) {
      row.setValueWithColumnName(name, null)
      continue
    }
    row.setValueWithColumnName(name, '')
  }
}

function addGeoJsonFeatureSafely(
  gp: GeoPackage,
  dao: FeatureDao,
  feature: GeoJSON.Feature,
  index: boolean,
): void {
  const origCreate = dao.create.bind(dao)
  dao.create = (object) => {
    prefillRowForSqlBind(object as FeatureRow, dao)
    return origCreate(object)
  }
  try {
    gp.addGeoJSONFeatureToGeoPackageWithFeatureDaoAndSrs(feature, dao, dao.srs, index)
  } finally {
    dao.create = origCreate
  }
}

function metaFromStoredRow(row: unknown, locId: string): Partial<FlatMeta> {
  if (!row || typeof row !== 'object') return {}
  return metaFromFeatureProperties(row as GeoJSON.GeoJsonProperties, locId)
}

function featureForInsert(
  locId: string,
  geometry: GeoJSON.Geometry,
  partial?: Partial<FlatMeta>,
  dao?: FeatureDao,
): GeoJSON.Feature {
  let props: Record<string, string>
  if (dao) {
    const ctx = daoAttributeContext(dao)
    props = propertiesForFeatureTable(ctx.names, ctx.skip, locId, partial)
  } else {
    props = propertiesForGpkgInsert(locId, partial)
  }
  return {
    type: 'Feature',
    properties: props,
    geometry,
  }
}

export async function insertFeature(
  gp: GeoPackage,
  tableName: string,
  kind: LayerKind,
  crs: CrsName,
  locId: string,
  geometry: GeoJSON.Geometry,
  meta?: Partial<Record<string, string>>,
): Promise<void> {
  await ensureFeatureTable(gp, tableName, kind, crs)
  const dao = gp.getFeatureDao(tableName)
  addGeoJsonFeatureSafely(gp, dao, featureForInsert(locId, geometry, meta, dao), true)
}

export function deleteFeaturesByLocId(gp: GeoPackage, tableName: string, locId: string): boolean {
  if (!tableExists(gp, tableName)) return false
  const dao = gp.getFeatureDao(tableName)
  const id = locId.trim()
  const matches = dao.queryForAllEq('loc_id', bindableString(id))
  for (const row of matches) {
    const pk = row.id ?? row.fid
    if (pk !== undefined && pk !== null) dao.deleteById(pk)
  }
  return matches.length > 0
}

const EDITABLE_META_KEYS = [
  'bezeichnung',
  'kategorie',
  'status',
  'kennzeichen',
  'pruefdatum',
  'notes',
] as const

export function updateFeatureMetadataInTable(
  gp: GeoPackage,
  tableName: string,
  locId: string,
  fields: Partial<Record<(typeof EDITABLE_META_KEYS)[number], string>>,
): boolean {
  if (!tableExists(gp, tableName)) return false
  const dao = gp.getFeatureDao(tableName)
  const id = locId.trim()
  const matches = dao.queryForAllEq('loc_id', bindableString(id))
  if (matches.length === 0) return false
  const allowed = attributeColumnSet(dao)
  const values: Record<string, string> = {}
  for (const key of EDITABLE_META_KEYS) {
    if (fields[key] !== undefined && allowed.has(key)) {
      values[key] = bindableString(fields[key])
    }
  }
  if (Object.keys(values).length === 0) return false
  dao.updateWithValues(values, 'loc_id = ?', [bindableString(id)])
  return true
}

export function updateFeatureGeometryInTable(
  gp: GeoPackage,
  tableName: string,
  locId: string,
  geometry: GeoJSON.Geometry,
): boolean {
  if (!tableExists(gp, tableName)) return false
  const dao = gp.getFeatureDao(tableName)
  const id = locId.trim()
  const matches = dao.queryForAllEq('loc_id', bindableString(id))
  if (matches.length === 0) return false
  const meta = metaFromStoredRow(matches[0], id)
  for (const row of matches) {
    const raw = row as { id?: number; fid?: number }
    const pk = raw.id ?? raw.fid
    if (pk !== undefined && pk !== null) dao.deleteById(pk)
  }
  addGeoJsonFeatureSafely(gp, dao, featureForInsert(id, geometry, meta, dao), true)
  return true
}

export async function importGeoJsonTable(
  gp: GeoPackage,
  tableName: string,
  kind: LayerKind,
  crs: CrsName,
  collection: GeoJSON.FeatureCollection,
): Promise<void> {
  await ensureFeatureTable(gp, tableName, kind, crs)
  const dao = gp.getFeatureDao(tableName)
  const normalized = collection.features.map((feature) => {
    const locId = locIdFromProperties(feature.properties)
    const geometry = feature.geometry
    if (!locId || !geometry) return null
    const meta = metaFromFlatAndFeature(feature.properties, locId)
    return featureForInsert(locId, geometry, meta, dao)
  })
  const valid = normalized.filter((f): f is GeoJSON.Feature => Boolean(f))
  if (valid.length === 0) return
  await gp.addGeoJSONFeaturesToGeoPackage(valid, tableName, true)
}

function metaFromFlatAndFeature(
  properties: GeoJSON.GeoJsonProperties,
  locId: string,
): Partial<Record<string, string>> {
  const flat: Partial<Record<string, string>> = { bezeichnung: locId }
  if (!properties || typeof properties !== 'object') return flat
  const src = properties as Record<string, unknown>
  for (const key of ['bezeichnung', 'kategorie', 'status', 'kennzeichen', 'pruefdatum', 'notes'] as const) {
    if (src[key] != null) flat[key] = String(src[key])
  }
  if (typeof src.status === 'string' && src.status) flat.status = src.status
  return flat
}

export function layerTableName(layerId: string, explicit?: string): string {
  return sanitizeGpkgTableName(explicit?.trim() || layerId)
}