import { describe, expect, it } from 'vitest'
import { bindableString, propertiesForFeatureTable, propertiesForGpkgInsert } from './fsmap-meta'

describe('fsmap-meta bindables', () => {
  it('propertiesForGpkgInsert never yields undefined fields', () => {
    const props = propertiesForGpkgInsert('A-01', {
      bezeichnung: undefined,
      status: undefined,
    })
    for (const value of Object.values(props)) {
      expect(value).not.toBeUndefined()
      expect(typeof value).toBe('string')
    }
  })

  it('bindableString maps undefined to empty string', () => {
    expect(bindableString(undefined)).toBe('')
    expect(bindableString(null)).toBe('')
    expect(bindableString('x')).toBe('x')
  })

  it('propertiesForFeatureTable only includes requested columns', () => {
    const props = propertiesForFeatureTable(
      ['loc_id', 'bezeichnung'],
      new Set(['fid', 'geom']),
      'X',
      { kategorie: 'foo' },
    )
    expect(props).toEqual({ loc_id: 'X', bezeichnung: 'X' })
    expect(props.kategorie).toBeUndefined()
  })
})