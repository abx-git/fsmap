import { describe, expect, it } from 'vitest'
import type { MapConfig } from '../types'
import type { WorkspaceFs } from './workspace-fs'
import { newLayerConfig, suggestLocIdForPrefix, updateFeatureGeometry } from './layer-data'

function memoryFs(files: Record<string, string>): WorkspaceFs {
  const store = new Map(Object.entries(files))
  return {
    name: 'test',
    kind: 'http',
    rootHandle: null,
    readText: async (path: string) => store.get(path) ?? null,
    readBlob: async () => null,
    listNames: async () => [],
    existsDir: async () => false,
    writeText: async (path: string, text: string) => {
      store.set(path, text)
    },
  }
}

describe('layer-data', () => {
  it('suggestLocIdForPrefix increments suffix', () => {
    expect(suggestLocIdForPrefix('SPL', ['SPL-A07', 'SPL-A08'])).toBe('SPL-A09')
    expect(suggestLocIdForPrefix('FWS', ['FWS-015'])).toMatch(/^FWS-/)
  })

  it('updateFeatureGeometry replaces matching locId', async () => {
    const config: MapConfig = {
      version: 1,
      title: 'T',
      crs: 'EPSG3857',
      center: [0, 0],
      initialZoom: 10,
      minZoom: 0,
      maxNativeZoom: 18,
      maxZoom: 20,
      tileFormat: 'png',
      mapDir: '_map',
      basemap: 'osm',
      localTiles: false,
      layers: [
        {
          id: 'objekte',
          label: 'Objekte',
          file: 'layers/objekte.geojson',
          type: 'polygon',
          visible: true,
        },
      ],
    }
    const fs = memoryFs({
      '_map/layers/objekte.geojson': JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { locId: 'SPL-A01' },
            geometry: { type: 'Point', coordinates: [10, 53] },
          },
        ],
      }),
    })
    await updateFeatureGeometry(fs, config, 'SPL-A01', {
      type: 'Point',
      coordinates: [11, 53.1],
    })
    const saved = JSON.parse((await fs.readText('_map/layers/objekte.geojson'))!)
    expect(saved.features[0].geometry.coordinates).toEqual([11, 53.1])
  })

  it('newLayerConfig avoids duplicate ids', () => {
    const a = newLayerConfig([], { label: 'Hydranten', type: 'point', rbasePrefix: 'FWS' })
    const b = newLayerConfig([a], { label: 'Hydranten 2', type: 'point' })
    expect(a.id).toBe('hydranten')
    expect(b.id).not.toBe(a.id)
  })
})