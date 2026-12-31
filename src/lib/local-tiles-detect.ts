import { mapJoin } from './load-map'
import type { WorkspaceFs } from './workspace-fs'

/** Prüft, ob unter `_map/tiles/` mindestens eine XYZ-Kachel liegt. */
export async function hasLocalTileFiles(
  fs: WorkspaceFs,
  mapDir: string,
  tileFormat: string,
): Promise<boolean> {
  const tilesDir = mapJoin(mapDir, 'tiles')
  const format = tileFormat.replace(/^\./, '') || 'png'
  const suffix = `.${format}`
  const zoomDirs = await fs.listNames(tilesDir)
  for (const zEntry of zoomDirs) {
    if (zEntry.kind !== 'directory') continue
    const xDirs = await fs.listNames(mapJoin(tilesDir, zEntry.name))
    for (const xEntry of xDirs) {
      if (xEntry.kind !== 'directory') continue
      const files = await fs.listNames(mapJoin(tilesDir, zEntry.name, xEntry.name))
      if (files.some((f) => f.kind === 'file' && f.name.endsWith(suffix))) {
        return true
      }
    }
  }
  return false
}