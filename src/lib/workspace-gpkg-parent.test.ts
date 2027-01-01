import { describe, expect, it } from 'vitest'
import { directoryContainsFile } from './workspace-gpkg'

describe('directoryContainsFile', () => {
  it('true when getFileHandle succeeds', async () => {
    const dir = {
      async getFileHandle(name: string) {
        if (name === 'test.gpkg') return { name }
        throw new DOMException('NotFound', 'NotFoundError')
      },
    } as unknown as FileSystemDirectoryHandle
    await expect(directoryContainsFile(dir, 'test.gpkg')).resolves.toBe(true)
  })

  it('false when file missing', async () => {
    const dir = {
      async getFileHandle() {
        throw new DOMException('NotFound', 'NotFoundError')
      },
    } as unknown as FileSystemDirectoryHandle
    await expect(directoryContainsFile(dir, 'x.gpkg')).resolves.toBe(false)
  })
})