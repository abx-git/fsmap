import { describe, expect, it } from 'vitest'
import { flattenMeta, recordLabel } from './meta'

describe('flattenMeta', () => {
  it('lifts nested data fields used by r-base', () => {
    const flat = flattenMeta(
      {
        locId: 'SPL-A04',
        bezeichnung: 'Stellplatz A04',
        data: { status: 'belegt', kennzeichen: 'D-EXAM' },
      },
      'SPL-A04',
    )
    expect(flat.status).toBe('belegt')
    expect(flat.kennzeichen).toBe('D-EXAM')
    expect(flat.locId).toBe('SPL-A04')
  })

  it('prefers top-level status over data', () => {
    const flat = flattenMeta(
      { locId: 'SPL-A01', status: 'frei', data: { status: 'belegt' } },
      'SPL-A01',
    )
    expect(flat.status).toBe('frei')
  })
})

describe('recordLabel', () => {
  it('includes the aircraft registration when present', () => {
    expect(
      recordLabel(
        {
          locId: 'SPL-A04',
          folderName: 'SPL-A04',
          meta: { locId: 'SPL-A04', kennzeichen: 'D-EXAM' },
          source: 'gpkg',
          raw: {},
          attachments: [],
        },
        'SPL-A04',
      ),
    ).toBe('SPL-A04 · D-EXAM')
  })
})
