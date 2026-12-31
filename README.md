# fsmap

Serverlose, offline-fähige Lageplan-App für denselben lokalen Workspace wie [fsidx](https://github.com/abx-git/fsidx) und [r-base](https://github.com/abx-git/r-base).

fsmap nutzt eine wählbare **Basemap** (z. B. OpenStreetMap) und optional lokale XYZ-Kacheln aus `_map/tiles/` als Extra. **Geometrie und Stammdaten** liegen in **`_map/data.gpkg`** (GeoPackage, eine Tabelle pro Ebene). **r-base** ist optional: gleicher `locId` wie in der Spalte `loc_id`, Embed und Anhänge nur wenn ein Ordner existiert.

## Was die App kann

- Lokalen Workspace über die File System Access API öffnen (Chrome / Edge)
- Kacheln direkt vom `FileSystemDirectoryHandle` lesen (`LocalTileLayer`)
- Zoom über die native Kachelstufe hinaus (`maxNativeZoom` / `maxZoom` bis 25)
- CRS `EPSG3857` oder `Simple` (Pixelkoordinaten ohne GPS)
- Ebenen ein- und ausblenden, **Ebenen anlegen** und Objekte zeichnen (Punkt/Linie/Fläche) — Speicherung in **GeoPackage** inkl. Stammdaten-Spalten (`bezeichnung`, `status`, …)
- Suche nach `locId` oder Kennzeichen
- Seitenpanel **Stammdaten** (GeoPackage) und optional **R-Base**-Embed bei lokalem Handle
- Beim ersten **Schreibzugriff** werden legacy `layers/*.geojson` nach `data.gpkg` migriert
- Einbettung in fsidx über Host-Protokoll v1 (`embed=1&parentOrigin=…`)
- Beispiel-Lageplan ohne Ordnerzugriff (mitgelieferter Demo-Workspace)

## Workspace

```
Workspace-Stamm/
  r-base.project.json
  fsmap.config.json          # optional: { "mapDir": "_map" }
  SPL-A04/
    meta.json
    mietvertrag.pdf
  FWS-012/
    meta.json
  _map/
    map.config.json
    tiles/{z}/{x}/{y}.png
    data.gpkg                   # Vektorebenen (Tabellen z. B. stellplaetze, hydranten)
    layers/*.geojson            # legacy — wird bei Schreibzugriff migriert
```

`map.config.json` folgt dem Schema in der Projektbeschreibung. `crs` darf `EPSG3857` oder `Simple` sein. **`basemap`** (z. B. `osm`, `cartoLight`, `none`, bei Simple auch `planImage`) setzt den Hintergrund; **`localTiles`: true** schaltet zusätzlich `_map/tiles/` ein. Bei **`basemap`: `planImage`** und CRS Simple zeigt fsmap eine Bilddatei unter dem Kartenordner, z. B. `_map/plan/lageplan.png` (`planImage.file`, optional `planImage.bounds`). Fehlen `basemap`/`localTiles`, gilt für neue Geokoordinaten-Projekte OpenStreetMap. Der Kartenordner heißt standardmäßig `_map` und lässt sich über `fsmap.config.json` oder `VITE_MAP_DIR` ändern.

`styleField` (z. B. `status`) kommt aus den **GeoPackage-Attributen**; optional ergänzt durch r-base `meta.json`.

## Entwicklung

```bash
npm install
npm run dev
```

Dev-Server: [http://127.0.0.1:3851](http://127.0.0.1:3851)

```bash
npm test
npm run build
npm run preview
```

Beispiel-Workspace und PWA-Icons neu erzeugen (Python 3 + Pillow):

```bash
npm run sample
npm run pwa:icons
```

## GitHub Pages

Ziel-Repository: [abx-git/fsmap](https://github.com/abx-git/fsmap). Live-URL nach dem ersten erfolgreichen Workflow-Lauf:

**https://abx-git.github.io/fsmap/**

Lokal bauen (gleicher Pfad wie CI):

```bash
BASE_PATH=/fsmap/ npm run build
```

### Erstes Deployment

1. `main` nach GitHub pushen (z. B. aus einem bestehenden Clone):

   ```bash
   git remote add github https://github.com/abx-git/fsmap.git   # einmalig
   git push -u github main
   ```

   Alternativ: Code aus dem Cursor-Origin-Spiegel `kalibuhr/fsmap` klonen und wie oben auf `github` pushen.

2. Einmalig unter **Settings → Pages** die Quelle **Deploy from a branch** → Branch **`gh-pages`** / **`/(root)`** wählen (gleiches Muster wie [abx-git/fsidx](https://github.com/abx-git/fsidx)).

3. Jeder Push auf `main` startet [`.github/workflows/pages.yml`](.github/workflows/pages.yml): Build mit `BASE_PATH=/fsmap/`, Tests, Publish auf `gh-pages` per Action.

Embed für fsidx: `embed.html?embed=1&parentOrigin=…` oder dieselbe Query an `index.html`.

## Host-Protokoll v1

Als Kind in fsidx:

| Richtung | Nachricht |
|----------|-----------|
| fsmap → Host | `fsmap/host-ready` |
| Host → fsmap | `fsmap/host-root` mit `rootHandle` (`FileSystemDirectoryHandle`) |
| Host → fsmap | `fsmap/host-mutated` (optional `locId`) |
| fsmap → Host | `fsmap/open-loc` mit `locId` |
| fsmap → Host | `fsmap/host-mutated` nach Änderung in r-base |

Als Host für r-base (Seitenpanel):

- iframe `…/r-base/embed.html?embed=1&parentOrigin=…&locId=SPL-A04`
- `r-base/host-ready` → `r-base/host-root`
- `r-base/host-mutated` lädt `meta.json` neu und aktualisiert Farbe und Tooltip

`VITE_RBASE_EMBED_ORIGIN` setzt die r-base-Basis-URL (Default `https://abx-git.github.io/r-base`).

## Stack

- TypeScript, Vite, React, Tailwind CSS v4
- Leaflet
- PWA / Service Worker
- Statisches Hosting, konfigurierbarer `BASE_PATH`

Kein Backend. Karten- und Sachdaten bleiben im lokalen Ordner.

## Browser

| Funktion | Chrome / Edge | Firefox / Safari |
|----------|----------------|------------------|
| Workspace öffnen | ja | nein |
| Beispiel-Lageplan | ja | ja |
| r-base-Embed | ja, mit Handle | nur meta.json |
