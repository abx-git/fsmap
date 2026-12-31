import type { BasemapId, CrsName, MapConfig } from '../types'
import { basemapAfterCrsChange } from './map-crs'
import type { WorkspaceFs } from './workspace-fs'
import { mapJoin } from './load-map'

export async function patchMapConfigBasemap(
  fs: WorkspaceFs,
  configPath: string,
  current: MapConfig,
  patch: { basemap: BasemapId; localTiles: boolean },
): Promise<void> {
  if (fs.kind !== 'handle' || !fs.rootHandle || !fs.writeText) {
    throw new Error('Basemap speichern: Schreibzugriff auf den Workspace fehlt.')
  }
  const text = await fs.readText(configPath)
  if (!text?.trim()) throw new Error(`${configPath} fehlt.`)
  let raw: Record<string, unknown>
  try {
    const parsed = JSON.parse(text) as unknown
    if (!parsed || typeof parsed !== 'object') throw new Error('invalid')
    raw = parsed as Record<string, unknown>
  } catch {
    throw new Error(`${configPath} ist kein gültiges JSON.`)
  }
  raw.basemap = patch.basemap
  raw.localTiles = patch.localTiles
  if (patch.basemap === 'localTiles') {
    raw.localTiles = true
  }
  if (typeof raw.version !== 'number') raw.version = current.version
  const next = `${JSON.stringify(raw, null, 2)}\n`
  await fs.writeText(configPath, next)
}

export function mapConfigPathFromLoaded(mapDir: string): string {
  return mapJoin(mapDir, 'map.config.json')
}

export async function patchMapConfigCrs(
  fs: WorkspaceFs,
  configPath: string,
  current: MapConfig,
  nextCrs: CrsName,
): Promise<{ basemap: BasemapId; localTiles: boolean }> {
  if (fs.kind !== 'handle' || !fs.rootHandle || !fs.writeText) {
    throw new Error('Projektion speichern: Schreibzugriff auf den Workspace fehlt.')
  }
  const text = await fs.readText(configPath)
  if (!text?.trim()) throw new Error(`${configPath} fehlt.`)
  let raw: Record<string, unknown>
  try {
    const parsed = JSON.parse(text) as unknown
    if (!parsed || typeof parsed !== 'object') throw new Error('invalid')
    raw = parsed as Record<string, unknown>
  } catch {
    throw new Error(`${configPath} ist kein gültiges JSON.`)
  }
  const nextBasemap = basemapAfterCrsChange(nextCrs, current.basemap, current.localTiles)
  raw.crs = nextCrs === 'Simple' ? 'Simple' : 'EPSG3857'
  raw.basemap = nextBasemap.basemap
  raw.localTiles = nextBasemap.localTiles
  if (nextBasemap.basemap === 'localTiles') {
    raw.localTiles = true
  }
  if (typeof raw.version !== 'number') raw.version = current.version
  const next = `${JSON.stringify(raw, null, 2)}\n`
  await fs.writeText(configPath, next)
  return nextBasemap
}