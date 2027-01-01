import { describe, expect, it } from 'vitest'
import { hasLocalTileFiles } from './local-tiles-detect'
import type { MapConfig } from '../types'
import type { WorkspaceFs } from './workspace-fs'

const baseConfig: MapConfig = {
  version: 2,
  title: 't',
  crs: 'EPSG3857',
  center: [0, 0],
  initialZoom: 1,
  minZoom: 0,
  maxNativeZoom: 4,
  maxZoom: 8,
  tileFormat: 'png',
  basemap: 'osm',
  localTiles: true,
  tilesDir: 'tiles',
  layers: [],
}

function mockFs(tree: Record<string, 'dir' | 'file'>): WorkspaceFs {
  const keys = Object.keys(tree)
  return {
    name: 'lageplan.gpkg',
    gpkgName: 'lageplan.gpkg',
    sidecarName: 'lageplan.fsmap.json',
    kind: 'http',
    rootHandle: null,
    gpkgHandle: null,
    tilesRootHandle: null,
    readText: async () => null,
    readBlob: async () => null,
    existsDir: async (path) => keys.some((k) => k === path || k.startsWith(`${path}/`)),
    listNames: async (path) => {
      const prefix = path ? `${path.replace(/\/$/, '')}/` : ''
      const names = new Map<string, 'file' | 'directory'>()
      for (const [key, kind] of Object.entries(tree)) {
        if (!key.startsWith(prefix)) continue
        const rest = key.slice(prefix.length)
        const slash = rest.indexOf('/')
        const name = slash === -1 ? rest : rest.slice(0, slash)
        if (!name) continue
        const childKind = slash === -1 ? (kind === 'dir' ? 'directory' : 'file') : 'directory'
        names.set(name, childKind)
      }
      return [...names.entries()].map(([name, k]) => ({ name, kind: k }))
    },
  }
}

describe('hasLocalTileFiles', () => {
  it('finds a png under tiles/z/x/', async () => {
    const fs = mockFs({
      'tiles/17/67890/42424.png': 'file',
    })
    expect(await hasLocalTileFiles(fs, baseConfig, 'png')).toBe(true)
  })

  it('returns false when tiles folder empty', async () => {
    const fs = mockFs({ tiles: 'dir' })
    expect(await hasLocalTileFiles(fs, baseConfig, 'png')).toBe(false)
  })
})