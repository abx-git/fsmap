#!/usr/bin/env python3
"""Leere fsmap-Vorlage: Ebene objekte (Polygon) mit fsmap-Metadaten-Spalten."""
from __future__ import annotations

import os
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


def main() -> None:
    empty = {c: gpd.pd.Series(dtype="str") for c in COLUMNS}
    gdf = gpd.GeoDataFrame(empty, geometry=gpd.GeoSeries([], crs="EPSG:4326"))
    for rel in ("public/fsmap-empty.gpkg", "src/assets/fsmap-empty.gpkg"):
        path = ROOT / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        gdf.to_file(path, driver="GPKG", layer="objekte")
        print(f"Wrote {path} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()