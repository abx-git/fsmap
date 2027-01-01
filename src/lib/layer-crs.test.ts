import { describe, expect, it } from 'vitest'
import { layerCrs, mapViewCrs } from './layer-crs'
import type { LoadedMap, MapLayerConfig } from '../types'

describe('layer-crs', () => {
  it('layerCrs falls back to project default', () => {
    const layer: MapLayerConfig = {
      id: 'a',
      label: 'A',
      file: 'data.gpkg',
      type: 'mixed',
      visible: true,
    }
    expect(layerCrs(layer, 'EPSG3857')).toBe('EPSG3857')
    expect(layerCrs({ ...layer, crs: 'Simple' }, 'EPSG3857')).toBe('Simple')
  })

  it('mapViewCrs uses active layer', () => {
    const loaded = {
      config: { crs: 'EPSG3857' as const },
      layers: [
        {
          config: {
            id: 'plan',
            label: 'Plan',
            file: 'data.gpkg',
            type: 'mixed' as const,
            visible: true,
            crs: 'Simple' as const,
          },
        },
      ],
    } as LoadedMap
    expect(mapViewCrs(loaded, 'plan')).toBe('Simple')
    expect(mapViewCrs(loaded, null)).toBe('EPSG3857')
  })
})