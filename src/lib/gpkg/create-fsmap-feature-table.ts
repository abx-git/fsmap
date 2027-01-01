import {
  BoundingBox,
  FeatureColumn,
  GeometryColumns,
  GeometryType,
  GeoPackageDataType,
  ProjectionConstants,
} from '@ngageoint/geopackage'
import type { GeoPackage } from '@ngageoint/geopackage'
import type { CrsName } from '../../types'
import { FSMAP_GPKG_COLUMNS } from './fsmap-meta'

const WORLD_BBOX = new BoundingBox(-180, 180, -90, 90)

export function featureTableIsOpenable(gp: GeoPackage, tableName: string): boolean {
  if (!gp.getFeatureTables().includes(tableName)) return false
  try {
    gp.getFeatureDao(tableName)
    return true
  } catch {
    return false
  }
}

/** Neue fsmap-Ebene: eine Tabelle mit Spalte `geom` (GEOMETRY) — Punkte, Linien und Flächen gemischt. */
export function createFsmapFeatureTable(
  gp: GeoPackage,
  tableName: string,
  _crs: CrsName,
): void {
  if (featureTableIsOpenable(gp, tableName)) return

  if (gp.connection.tableExists(tableName)) {
    throw new Error(
      `Tabellenname „${tableName}“ existiert bereits ohne gültige GeoPackage-Geometriespalte. Bitte anderen Ebenennamen wählen.`,
    )
  }

  const geometryColumn = new GeometryColumns()
  geometryColumn.table_name = tableName
  geometryColumn.column_name = 'geom'
  geometryColumn.geometry_type_name = 'GEOMETRY'
  geometryColumn.z = 0
  geometryColumn.m = 0

  let columnNumber = 0
  const columns = [
    FeatureColumn.createPrimaryKeyColumn(columnNumber++, 'fid'),
    FeatureColumn.createGeometryColumn(
      columnNumber++,
      'geom',
      GeometryType.GEOMETRY,
      false,
      undefined,
    ),
  ]
  for (const name of FSMAP_GPKG_COLUMNS) {
    columns.push(FeatureColumn.createColumn(columnNumber++, name, GeoPackageDataType.TEXT, false))
  }

  gp.createFeatureTable(
    tableName,
    geometryColumn,
    columns,
    WORLD_BBOX,
    ProjectionConstants.EPSG_CODE_4326,
  )
}