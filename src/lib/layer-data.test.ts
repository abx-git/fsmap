import { describe, expect, it } from 'vitest'
import { newLayerConfig, suggestLocIdForPrefix } from './layer-data'

describe('layer-data', () => {
  it('suggestLocIdForPrefix increments suffix', () => {
    expect(suggestLocIdForPrefix('SPL', ['SPL-A07', 'SPL-A08'])).toBe('SPL-A09')
    expect(suggestLocIdForPrefix('FWS', ['FWS-015'])).toMatch(/^FWS-/)
  })

  it('newLayerConfig avoids duplicate ids and defaults to mixed layer', () => {
    const a = newLayerConfig([], { label: 'Hydranten', idPrefix: 'FWS' })
    const b = newLayerConfig([a], { label: 'Hydranten 2' })
    expect(a.id).toBe('hydranten')
    expect(b.id).not.toBe(a.id)
    expect(a.file).toBe('data.gpkg')
    expect(a.type).toBe('mixed')
    expect(a.idPrefix).toBe('FWS')
  })
})