#!/usr/bin/env python3
"""Generate the bundled sample airfield workspace: XYZ tiles, GeoJSON, r-base records."""

from __future__ import annotations

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "sample-workspace"
TILES = OUT / "_map" / "tiles"

CENTER_LAT = 53.6
CENTER_LON = 10.0
MIN_ZOOM = 16
MAX_ZOOM = 19
TILE = 256

# Local metres around the airfield origin (east, north).
STANDS = [
    ("SPL-A01", -210, -70, "frei", None),
    ("SPL-A02", -150, -70, "belegt", "D-EABC"),
    ("SPL-A03", -90, -70, "frei", None),
    ("SPL-A04", -30, -70, "belegt", "D-EXAM"),
    ("SPL-A05", 30, -70, "wartung", None),
    ("SPL-A06", 90, -70, "frei", None),
    ("SPL-A07", 150, -70, "belegt", "D-KITE"),
    ("SPL-A08", 210, -70, "frei", None),
]

HYDRANTS = [
    ("FWS-012", -180, -20, "2026-04-12", "Vorfeld West"),
    ("FWS-013", 0, -20, "2026-09-03", "Vorfeld Mitte"),
    ("FWS-014", 180, -20, "2025-11-18", "Vorfeld Ost"),
    ("FWS-015", -40, 95, "2026-01-22", "Halle Nord"),
]


def metres_to_lonlat(east: float, north: float) -> tuple[float, float]:
    dlat = north / 111_320.0
    dlon = east / (111_320.0 * math.cos(math.radians(CENTER_LAT)))
    return CENTER_LON + dlon, CENTER_LAT + dlat


def lonlat_to_world(lon: float, lat: float, zoom: int) -> tuple[float, float]:
    n = 2**zoom
    x = (lon + 180.0) / 360.0 * n * TILE
    lat_rad = math.radians(lat)
    y = (1.0 - math.log(math.tan(lat_rad) + 1.0 / math.cos(lat_rad)) / math.pi) / 2.0 * n * TILE
    return x, y


def lonlat_to_tile(lon: float, lat: float, zoom: int) -> tuple[int, int]:
    x, y = lonlat_to_world(lon, lat, zoom)
    return int(x // TILE), int(y // TILE)


def font(size: int) -> ImageFont.ImageFont:
    for candidate in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ):
        path = Path(candidate)
        if path.exists():
            return ImageFont.truetype(str(path), size)
    return ImageFont.load_default()


def draw_master(zoom: int) -> tuple[Image.Image, int, int]:
    corners = [
        metres_to_lonlat(-420, -220),
        metres_to_lonlat(420, -220),
        metres_to_lonlat(-420, 220),
        metres_to_lonlat(420, 220),
    ]
    xs, ys = [], []
    for lon, lat in corners:
        x, y = lonlat_to_world(lon, lat, zoom)
        xs.append(x)
        ys.append(y)
    min_tx = int(min(xs) // TILE) - 1
    max_tx = int(max(xs) // TILE) + 1
    min_ty = int(min(ys) // TILE) - 1
    max_ty = int(max(ys) // TILE) + 1
    width = (max_tx - min_tx + 1) * TILE
    height = (max_ty - min_ty + 1) * TILE
    origin_x = min_tx * TILE
    origin_y = min_ty * TILE

    img = Image.new("RGB", (width, height), (92, 122, 78))
    draw = ImageDraw.Draw(img)

    def xy(east: float, north: float) -> tuple[float, float]:
        lon, lat = metres_to_lonlat(east, north)
        x, y = lonlat_to_world(lon, lat, zoom)
        return x - origin_x, y - origin_y

    def poly(points: list[tuple[float, float]], fill: tuple[int, int, int]) -> None:
        draw.polygon([xy(e, n) for e, n in points], fill=fill)

    # Grass already filled. Draw a slightly darker field boundary.
    poly([(-400, -200), (400, -200), (400, 200), (-400, 200)], (78, 108, 68))
    poly([(-380, -180), (380, -180), (380, 180), (-380, 180)], (96, 128, 80))

    # Runway 07/25
    poly([(-340, 28), (340, 28), (340, 72), (-340, 72)], (58, 62, 68))
    poly([(-330, 36), (330, 36), (330, 64), (-330, 64)], (72, 76, 82))
    # Centre line
    x1, y1 = xy(-300, 50)
    x2, y2 = xy(300, 50)
    draw.line([(x1, y1), (x2, y2)], fill=(230, 230, 220), width=max(1, zoom - 14))
    # Threshold bars
    for east in (-320, 320):
        a = xy(east, 34)
        b = xy(east, 66)
        draw.line([a, b], fill=(240, 240, 230), width=max(2, zoom - 13))

    # Taxiway
    poly([(-40, 28), (40, 28), (40, -40), (-40, -40)], (70, 74, 80))
    # Apron
    poly([(-250, -40), (250, -40), (250, -130), (-250, -130)], (86, 90, 96))

    # Hangar
    poly([(-90, 100), (90, 100), (90, 160), (-90, 160)], (120, 92, 64))
    poly([(-80, 110), (80, 110), (80, 150), (-80, 150)], (148, 112, 78))

    label = font(max(11, (zoom - 14) * 6))
    small = font(max(9, (zoom - 14) * 4))
    hx, hy = xy(0, 130)
    draw.text((hx, hy), "HALLE", fill=(40, 28, 18), font=label, anchor="mm")
    rx, ry = xy(0, 50)
    draw.text((rx, ry - 18), "07 / 25", fill=(236, 236, 228), font=small, anchor="mm")

    # Stands and hydrants stay off the raster so GeoJSON overlays own the labels.
    return img, min_tx, min_ty


def slice_tiles(img: Image.Image, min_tx: int, min_ty: int, zoom: int) -> list[str]:
    written: list[str] = []
    cols = img.width // TILE
    rows = img.height // TILE
    for row in range(rows):
        for col in range(cols):
            tile = img.crop((col * TILE, row * TILE, (col + 1) * TILE, (row + 1) * TILE))
            z, x, y = zoom, min_tx + col, min_ty + row
            folder = TILES / str(z) / str(x)
            folder.mkdir(parents=True, exist_ok=True)
            path = folder / f"{y}.png"
            tile.save(path, "PNG", optimize=True)
            written.append(f"_map/tiles/{z}/{x}/{y}.png")
    return written


def stand_polygon(east: float, north: float) -> list[list[float]]:
    stand_w, stand_h = 44, 36
    corners = [
        (east - stand_w / 2, north - stand_h / 2),
        (east + stand_w / 2, north - stand_h / 2),
        (east + stand_w / 2, north + stand_h / 2),
        (east - stand_w / 2, north + stand_h / 2),
        (east - stand_w / 2, north - stand_h / 2),
    ]
    ring = []
    for e, n in corners:
        lon, lat = metres_to_lonlat(e, n)
        ring.append([round(lon, 8), round(lat, 8)])
    return ring


def write_json(path: Path, data: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def write_meta(loc_id: str, payload: dict) -> None:
    folder = OUT / loc_id
    folder.mkdir(parents=True, exist_ok=True)
    write_json(folder / "meta.json", payload)
    note = folder / "hinweis.txt"
    note.write_text(
        f"Beispielanhang zu {loc_id}. Im echten Workspace liegen hier PDFs und Fotos.\n",
        encoding="utf-8",
    )


def main() -> None:
    if OUT.exists():
        for path in sorted(OUT.rglob("*"), reverse=True):
            if path.is_file():
                path.unlink()
            elif path.is_dir():
                path.rmdir()
    OUT.mkdir(parents=True, exist_ok=True)

    files: list[str] = []
    for zoom in range(MIN_ZOOM, MAX_ZOOM + 1):
        master, min_tx, min_ty = draw_master(zoom)
        files.extend(slice_tiles(master, min_tx, min_ty, zoom))

    stands_fc = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"locId": loc_id, "status": status},
                "geometry": {"type": "Polygon", "coordinates": [stand_polygon(east, north)]},
            }
            for loc_id, east, north, status, _k in STANDS
        ],
    }
    hydrants_fc = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"locId": loc_id},
                "geometry": {
                    "type": "Point",
                    "coordinates": [round(lon, 8), round(lat, 8)],
                },
            }
            for loc_id, east, north, _d, _l in HYDRANTS
            for lon, lat in [metres_to_lonlat(east, north)]
        ],
    }
    write_json(OUT / "_map" / "layers" / "stellplaetze.geojson", stands_fc)
    write_json(OUT / "_map" / "layers" / "hydranten.geojson", hydrants_fc)
    files.extend(
        [
            "_map/layers/stellplaetze.geojson",
            "_map/layers/hydranten.geojson",
        ]
    )

    config = {
        "version": 1,
        "title": "Lageplan Flugplatz",
        "crs": "EPSG3857",
        "center": [CENTER_LAT, CENTER_LON],
        "initialZoom": 17,
        "minZoom": 16,
        "maxNativeZoom": 19,
        "maxZoom": 25,
        "tileFormat": "png",
        "layers": [
            {
                "id": "stellplaetze",
                "label": "Stellplätze",
                "file": "layers/stellplaetze.geojson",
                "type": "polygon",
                "visible": True,
                "rbasePrefix": "SPL",
                "styleField": "status",
                "styleMap": {
                    "frei": {"color": "#16a34a", "fillOpacity": 0.35},
                    "belegt": {"color": "#dc2626", "fillOpacity": 0.35},
                    "wartung": {"color": "#d97706", "fillOpacity": 0.4},
                },
            },
            {
                "id": "hydranten",
                "label": "Wasseranschlüsse / Hydranten",
                "file": "layers/hydranten.geojson",
                "type": "point",
                "visible": True,
                "rbasePrefix": "FWS",
            },
        ],
    }
    write_json(OUT / "_map" / "map.config.json", config)
    files.append("_map/map.config.json")

    write_json(
        OUT / "r-base.project.json",
        {
            "configVersion": 1,
            "schemas": {"configVersion": 1, "defaultSchemaId": "flugplatz", "schemas": []},
            "settings": {"webdav": {"baseUrl": "", "username": ""}},
        },
    )
    files.append("r-base.project.json")

    now = "2026-12-01T08:00:00.000Z"
    for loc_id, _e, _n, status, kennzeichen in STANDS:
        write_meta(
            loc_id,
            {
                "schemaVersion": 1,
                "locId": loc_id,
                "bezeichnung": f"Stellplatz {loc_id[-3:]}",
                "kategorie": "Stellplatz",
                "status": status,
                "kennzeichen": kennzeichen or "",
                "lastModified": now,
                "notes": "Beispieldatensatz für fsmap.",
                "tags": ["lageplan"],
                "files": [
                    {
                        "path": "hinweis.txt",
                        "sha256": "",
                        "size": 0,
                        "mime": "text/plain",
                        "lastModified": now,
                    }
                ],
                "sync": {"lastSyncedAt": None, "remoteEtag": None},
            },
        )
        files.extend([f"{loc_id}/meta.json", f"{loc_id}/hinweis.txt"])

    for loc_id, _e, _n, pruefdatum, label in HYDRANTS:
        write_meta(
            loc_id,
            {
                "schemaVersion": 1,
                "locId": loc_id,
                "bezeichnung": label,
                "kategorie": "Hydrant",
                "status": "bereit",
                "pruefdatum": pruefdatum,
                "lastModified": now,
                "notes": "Beispielhydrant für fsmap.",
                "tags": ["lageplan"],
                "files": [
                    {
                        "path": "hinweis.txt",
                        "sha256": "",
                        "size": 0,
                        "mime": "text/plain",
                        "lastModified": now,
                    }
                ],
                "sync": {"lastSyncedAt": None, "remoteEtag": None},
            },
        )
        files.extend([f"{loc_id}/meta.json", f"{loc_id}/hinweis.txt"])

    write_json(OUT / "manifest.json", {"rootName": "Beispiel-Flugplatz", "files": sorted(files)})
    print(f"Wrote {len(files)} files under {OUT}")
    print("Hinweis: GeoJSON wird beim ersten Schreibzugriff in data.gpkg migriert.")


if __name__ == "__main__":
    main()
