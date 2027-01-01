# fsmap

**fsmap** ist ein browserbasiertes Werkzeug für **GeoPackage** (`.gpkg`): Vektorebenen, Stammdaten und Zeichnen — wie ein schlankes Plugin für GeoPackage-Dateien.

## Start

1. **GeoPackage öffnen** — `.gpkg` mit Lese-/Schreibzugriff wählen (Chrome/Edge).
2. Optional **Sidecar** — dieselbe Namensbasis mit Endung `.fsmap.json` (z. B. `lageplan.fsmap.json` neben `lageplan.gpkg`). Ohne Sidecar werden Feature-Tabellen automatisch erkannt; beim Speichern wird die Sidecar angelegt.
3. Optional **Kachelordner** — separates Verzeichnis mit XYZ-Kacheln (`{z}/{x}/{y}.png`) als Hintergrund, damit große Kachelmengen nicht in der GPKG liegen.

**Neue GeoPackage anlegen** erstellt Datei + Sidecar mit einer leeren Ebene `objekte`.

## Sidecar (`*.fsmap.json`, Version 2)

- Karten-**Projekt**: `title`, `center`, Zoom-Grenzen, `basemap`, `localTiles`, `tilesDir`
- `crs` auf Projektebene = **Standard-Projektion** für neue Ebenen und Fallback, wenn eine Ebene kein eigenes `crs` hat
- `layers[]`: `table`, `type`, optional `idPrefix`, optional **`crs`** (Projektion der Ebene — beim Anlegen festlegen; später nicht änderbar)
- `localTiles: true` und `tilesDir: "tiles"` wenn Kacheln im Nachbarordner oder über „Kachelordner auswählen“ verknüpft sind

### Wo Eigenschaften gesetzt werden

| Eigenschaft | Anlegen | Ändern in der UI |
|-------------|---------|------------------|
| Projektion | Neues Projekt (Standard) + **Neue Ebene** | nicht (Wechsel nur durch aktive Ebene in der Ansicht) |
| Basemap / lokale Kacheln | Neues Projekt | Panel **Hintergrund** (Sidecar) |
| Ebene (Tabelle, Präfix, Typ mixed) | **Neue Ebene** | löschen; Objekte zeichnen / Stammdaten |
| Feature-Geometrie & Metadaten | Zeichnen / Detailpanel | Detailpanel, Karte (Geometrie bearbeiten) |
| Sichtbarkeit Ebene | Sidecar `visible` | Checkbox in **Ebenen & Daten** (Session) |

Die **Leaflet-Ansicht** (GPS vs. Pixel) folgt der Projektion der **aktiven Ebene**.

Flächen lassen sich im Detailpanel **duplizieren** (Kopie mit neuer `loc_id`, leicht versetzt) und auf der Karte **als Ganzes verschieben**. Das Messtool misst Strecke und Fläche; bei GPS in m/km bzw. m²/ha, bei Pixelplänen in px.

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