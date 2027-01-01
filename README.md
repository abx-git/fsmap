# fsmap

**fsmap** ist ein browserbasiertes Werkzeug für **GeoPackage** (`.gpkg`): Vektorebenen, Stammdaten und Zeichnen — wie ein schlankes Plugin für GeoPackage-Dateien.

## Start

1. **GeoPackage öffnen** — `.gpkg` mit Lese-/Schreibzugriff wählen (Chrome/Edge).
2. Optional **Sidecar** — dieselbe Namensbasis mit Endung `.fsmap.json` (z. B. `lageplan.fsmap.json` neben `lageplan.gpkg`). Ohne Sidecar werden Feature-Tabellen automatisch erkannt; beim Speichern wird die Sidecar angelegt.
3. Optional **Kachelordner** — separates Verzeichnis mit XYZ-Kacheln (`{z}/{x}/{y}.png`) als Hintergrund, damit große Kachelmengen nicht in der GPKG liegen.

**Neue GeoPackage anlegen** erstellt Datei + Sidecar mit einer leeren Ebene `objekte`.

## Sidecar (`*.fsmap.json`, Version 2)

- `basemap`, `crs`, `center`, Zoom, `layers[]` mit `table` + `type`
- `localTiles: true` und `tilesDir: "tiles"` wenn Kacheln im Nachbarordner oder über „Kachelordner auswählen“ verknüpft sind

## fsidx-Einbettung

Host-Protokoll **v2**: `fsmap/host-gpkg` übergibt `gpkgHandle`, `parentHandle`, optional `tilesHandle`.

## Entwicklung

```bash
npm install
npm run dev
npm test
npm run build
```

Beispiel unter `public/sample/` (`flugplatz.gpkg` + `flugplatz.fsmap.json` + `tiles/`). Optional erzeugen:

```bash
python3 -c "…"  # siehe Skript-Hinweis in scripts/build-sample-gpkg.mjs
```

## Lizenz

Projekt des Nutzers / siehe Repository.