import L from 'leaflet'
import type { WorkspaceFs } from './workspace-fs'
import { mapJoin } from './load-map'

const EMPTY_TILE_CLASS = 'fsmap-tile-empty'

export type LocalTileLayerOptions = L.TileLayerOptions & {
  fs: WorkspaceFs
  mapDir: string
  tileFormat: string
}

/**
 * Leaflet tile layer that reads XYZ tiles from a workspace folder
 * (`tiles/{z}/{x}/{y}.{format}`) via File System Access or HTTP sample files.
 */
export class LocalTileLayer extends L.TileLayer {
  private readonly fs: WorkspaceFs
  private readonly mapDir: string
  private readonly tileFormat: string
  private readonly objectUrls = new WeakMap<HTMLElement, string>()

  constructor(options: LocalTileLayerOptions) {
    const { fs, mapDir, tileFormat, ...tileOptions } = options
    super('', tileOptions)
    this.fs = fs
    this.mapDir = mapDir
    this.tileFormat = tileFormat.replace(/^\./, '') || 'png'
    this.on('tileunload', this.handleTileUnload, this)
  }

  override createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    const img = document.createElement('img')
    img.alt = ''
    img.setAttribute('role', 'presentation')

    const markEmpty = () => {
      img.classList.add(EMPTY_TILE_CLASS)
      done(undefined, img)
    }

    void this.readTile(coords)
      .then((blob) => {
        if (!blob) {
          markEmpty()
          return
        }
        const url = URL.createObjectURL(blob)
        this.objectUrls.set(img, url)
        L.DomEvent.on(img, 'load', () => done(undefined, img))
        L.DomEvent.on(img, 'error', () => {
          this.revoke(img)
          markEmpty()
        })
        img.src = url
      })
      .catch(() => {
        markEmpty()
      })

    return img
  }

  private async readTile(coords: L.Coords): Promise<Blob | null> {
    const path = mapJoin(
      this.mapDir,
      'tiles',
      String(coords.z),
      String(coords.x),
      `${coords.y}.${this.tileFormat}`,
    )
    return this.fs.readBlob(path)
  }

  private handleTileUnload(event: L.TileEvent): void {
    this.revoke(event.tile)
  }

  private revoke(tile: HTMLElement): void {
    const url = this.objectUrls.get(tile)
    if (!url) return
    URL.revokeObjectURL(url)
    this.objectUrls.delete(tile)
  }
}

export function createLocalTileLayer(options: LocalTileLayerOptions): LocalTileLayer {
  return new LocalTileLayer(options)
}
