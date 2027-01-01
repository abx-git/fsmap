import { describe, expect, it } from 'vitest'
import { sanitizeSqlBindParams } from './gpkg-sql-bind-guard'

describe('sanitizeSqlBindParams', () => {
  it('maps undefined to null in arrays and objects', () => {
    expect(sanitizeSqlBindParams([1, undefined, 'a'])).toEqual([1, null, 'a'])
    expect(sanitizeSqlBindParams({ fid: undefined, name: 'x' })).toEqual({ fid: null, name: 'x' })
  })
})