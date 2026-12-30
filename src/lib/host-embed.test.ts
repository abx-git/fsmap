import { describe, expect, it } from 'vitest'
import { parseEmbedBoot } from './host-embed'

describe('parseEmbedBoot', () => {
  it('requires embed=1 and a parent origin', () => {
    expect(parseEmbedBoot('?embed=1&parentOrigin=https://example.test')).toEqual({
      parentOrigin: 'https://example.test',
      locId: null,
    })
    expect(parseEmbedBoot('?embed=1')).toBeNull()
    expect(parseEmbedBoot('')).toBeNull()
  })

  it('reads an optional locId', () => {
    expect(
      parseEmbedBoot('?embed=1&parentOrigin=https://example.test&locId=SPL-A04'),
    ).toEqual({
      parentOrigin: 'https://example.test',
      locId: 'SPL-A04',
    })
  })
})
