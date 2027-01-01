#!/usr/bin/env python3
"""Leere fsmap-Vorlage: Ebene objekte (Polygon) mit fsmap-Metadaten-Spalten."""
from __future__ import annotations

from pathlib import Path

import geopandas as gpd

ROOT = Path(__file__).resolve().parents[1]
COLUMNS = [
    "loc_id",
    "bezeichnung",
    "kategorie",
    "status",
    "kennzeichen",
    "pruefdatum",
    "notes",
]


def patch_ogr_empty_gpkg(path: Path) -> None:
    import sqlite3

    con = sqlite3.connect(path)
    try:
        con.execute(
            """
            UPDATE gpkg_geometry_columns
            SET geometry_type_name = 'POLYGON', z = 0, m = 0
            WHERE table_name = 'objekte'
            """
        )
        con.commit()
    finally:
        con.close()


def main() -> None:
    empty = {c: gpd.pd.Series(dtype="str") for c in COLUMNS}
    gdf = gpd.GeoDataFrame(empty, geometry=gpd.GeoSeries([], crs="EPSG:4326"))
    for rel in ("public/fsmap-empty.gpkg", "src/assets/fsmap-empty.gpkg"):
        path = ROOT / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        gdf.to_file(path, driver="GPKG", layer="objekte")
        patch_ogr_empty_gpkg(path)
        print(f"Wrote {path} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()