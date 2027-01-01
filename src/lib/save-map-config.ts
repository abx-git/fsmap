import type { BasemapId, CrsName, MapConfig } from '../types'
import { parseMapConfig, serializeMapConfig } from './map-config'
import { basemapAfterCrsChange } from './map-crs'
import type { WorkspaceFs } from './workspace-fs'

function assertWritable(fs: WorkspaceFs): asserts fs is WorkspaceFs & {
  writeText: (relPath: string, contents: string) => Promise<void>
} {
  if (fs.kind !== 'gpkg' || !fs.gpkgHandle || !fs.writeText) {
    throw new Error('Speichern: Schreibzugriff auf die GeoPackage-Datei fehlt.')
  }
}

async function readConfig(fs: WorkspaceFs, configPath: string): Promise<MapConfig> {
  const text = await fs.readText(configPath)
  if (!text?.trim()) throw new Error(`${configPath} fehlt.`)
  try {
    return parseMapConfig(JSON.parse(text) as unknown)
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Konfiguration')) throw err
    throw new Error(`${configPath} ist kein gültiges JSON.`)
  }
}

async function writeConfig(fs: WorkspaceFs, configPath: string, config: MapConfig): Promise<void> {
  assertWritable(fs)
  await fs.writeText(configPath, serializeMapConfig(config))
}

export async function patchMapConfigBasemap(
  fs: WorkspaceFs,
  configPath: string,
  current: MapConfig,
  patch: { basemap: BasemapId; localTiles: boolean },
): Promise<void> {
  const config = await readConfig(fs, configPath)
  const next: MapConfig = {
    ...current,
    ...config,
    basemap: patch.basemap,
    localTiles: patch.localTiles,
  }
  await writeConfig(fs, configPath, next)
}

export async function patchMapConfigCrs(
  fs: WorkspaceFs,
  configPath: string,
  current: MapConfig,
  nextCrs: CrsName,
): Promise<{ basemap: BasemapId; localTiles: boolean }> {
  const config = await readConfig(fs, configPath)
  const nextBasemap = basemapAfterCrsChange(nextCrs, current.basemap, current.localTiles)
  const next: MapConfig = {
    ...current,
    ...config,
    crs: nextCrs,
    basemap: nextBasemap.basemap,
    localTiles: nextBasemap.localTiles,
  }
  await writeConfig(fs, configPath, next)
  return nextBasemap
}