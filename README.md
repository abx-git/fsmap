# fsmap

Serverlose, offline-fähige Lageplan-App für denselben lokalen Workspace wie [fsidx](https://github.com/abx-git/fsidx).

fsmap nutzt eine wählbare **Basemap** (z. B. OpenStreetMap) und optional lokale XYZ-Kacheln aus `_map/tiles/` als Extra. **Geometrie und Stammdaten** liegen in **`_map/data.gpkg`** (GeoPackage, eine Tabelle pro Ebene).

## Was die App kann

- Lokalen Workspace über die File System Access API öffnen (Chrome / Edge)
- Kacheln direkt vom `FileSystemDirectoryHandle` lesen (`LocalTileLayer`)
- Zoom über die native Kachelstufe hinaus (`maxNativeZoom` / `maxZoom` bis 25)
- CRS `EPSG3857` oder `Simple` (Pixelkoordinaten ohne GPS)
- Ebenen ein- und ausblenden, **Ebenen anlegen** und Objekte zeichnen (Punkt/Linie/Fläche) — Speicherung in **GeoPackage**
- **Stammdaten bearbeiten** im Seitenpanel (schreibt in GeoPackage-Spalten)
- Suche nach `locId` oder Kennzeichen
- Beim ersten **Schreibzugriff** werden legacy `layers/*.geojson` nach `data.gpkg` migriert
- Einbettung in fsidx über Host-Protokoll v1 (`embed=1&parentOrigin=…`)
- Beispiel-Lageplan ohne Ordnerzugriff (mitgelieferter Demo-Workspace)

## Workspace

```
Workspace-Stamm/
  fsmap.config.json          # optional: { "mapDir": "_map" }
  _map/
    map.config.json
    data.gpkg                # Vektorebenen + Stammdaten
    tiles/{z}/{x}/{y}.png    # optional
    layers/*.geojson         # legacy — wird bei Schreibzugriff migriert
```

`map.config.json`: `geopackage` (Default `data.gpkg`), pro Ebene `table` und optional `idPrefix`. **`basemap`**, **`localTiles`**, **`planImage`** wie zuvor. `styleField` (z. B. `status`) liest GeoPackage-Attribute.

### Stammdaten-Spalten (pro Feature)

`loc_id`, `bezeichnung`, `kategorie`, `status`, `kennzeichen`, `pruefdatum`, `notes`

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

**https://abx-git.github.io/fsmap/**

```bash
BASE_PATH=/fsmap/ npm run build
```

Embed für fsidx: `embed.html?embed=1&parentOrigin=…`

## Host-Protokoll v1 (fsidx)

| Richtung | Nachricht |
|----------|-----------|
| fsmap → Host | `fsmap/host-ready` |
| Host → fsmap | `fsmap/host-root` mit `rootHandle` |
| Host → fsmap | `fsmap/host-open-loc` mit `locId` |
| fsmap → Host | `fsmap/open-loc` mit `locId` |
| fsmap → Host | `fsmap/host-mutated` nach Änderung an Karte/Stammdaten |

## Stack

- TypeScript, Vite, React, Tailwind CSS v4, Leaflet, `@ngageoint/geopackage`
- PWA / Service Worker

Kein Backend. Karten- und Sachdaten bleiben im lokalen Ordner.

## Browser

| Funktion | Chrome / Edge | Firefox / Safari |
|----------|----------------|------------------|
| Workspace öffnen | ja | nein |
| Beispiel-Lageplan | ja | ja |
| Stammdaten speichern | ja, mit Handle | nein |