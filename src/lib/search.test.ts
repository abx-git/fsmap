import { describe, expect, it } from 'vitest'
import { collectHits, filterHits } from './search'
import type { LoadedLayer } from '../types'

const layers: LoadedLayer[] = [
  {
    config: {
      id: 'stellplaetze',
      label: 'Stellplätze',
      file: 'layers/stellplaetze.geojson',
      type: 'polygon',
      visible: true,
    },
    geojson: {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { locId: 'SPL-A04' },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [10, 53.6],
                [10.001, 53.6],
                [10.001, 53.601],
                [10, 53.601],
                [10, 53.6],
              ],
            ],
          },
        },
      ],
    },
  },
]

describe('search', () => {
  it('finds a stand by registration', () => {
    const records = new Map([
      [
        'SPL-A04',
        {
          locId: 'SPL-A04',
          folderName: 'SPL-A04',
          meta: { locId: 'SPL-A04', kennzeichen: 'D-EXAM', bezeichnung: 'Stellplatz A04' },
          source: 'gpkg' as const,
          raw: {},
          attachments: [],
        },
      ],
    ])
    const hits = collectHits(layers, records)
    expect(filterHits(hits, 'd-exam')).toHaveLength(1)
    expect(filterHits(hits, 'FWS')).toHaveLength(0)
  })
})
