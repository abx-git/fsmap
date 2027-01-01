import { describe, expect, it } from 'vitest'
import { bindableString, propertiesForGpkgInsert } from './fsmap-meta'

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
})