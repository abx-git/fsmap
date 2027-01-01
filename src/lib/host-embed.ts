/** Host-Protokoll für fsidx-Einbettung (v2 — GeoPackage-Datei). */
export const HOST_PROTOCOL_VERSION = 2

export const HOST_GPKG_MESSAGE = 'fsmap/host-gpkg'
export const HOST_READY_MESSAGE = 'fsmap/host-ready'
export const HOST_MUTATED_MESSAGE = 'fsmap/host-mutated'
export const HOST_OPEN_LOC_MESSAGE = 'fsmap/open-loc'

export type EmbedBoot = {
  parentOrigin: string
  locId?: string | null
}

export type HostGpkgPayload = {
  gpkgHandle: FileSystemFileHandle
  parentHandle: FileSystemDirectoryHandle
  tilesHandle?: FileSystemDirectoryHandle | null
  locId?: string | null
}

export function parseEmbedBoot(search = window.location.search): EmbedBoot | null {
  const params = new URLSearchParams(search)
  if (params.get('embed') !== '1') return null
  const parentOrigin = params.get('parentOrigin')?.trim()
  if (!parentOrigin) return null
  try {
    new URL(parentOrigin)
  } catch {
    return null
  }
  const locIdRaw = params.get('locId')
  const locId = locIdRaw?.trim() ? locIdRaw.trim() : null
  return { parentOrigin, locId }
}

export function postToHost(parentOrigin: string, payload: Record<string, unknown>): void {
  if (window.parent === window) return
  window.parent.postMessage(payload, parentOrigin)
}

export function notifyHostReady(parentOrigin: string): void {
  postToHost(parentOrigin, {
    type: HOST_READY_MESSAGE,
    hostProtocol: HOST_PROTOCOL_VERSION,
  })
}

export function notifyHostMutated(parentOrigin: string, reason?: string): void {
  postToHost(parentOrigin, {
    type: HOST_MUTATED_MESSAGE,
    ...(reason ? { reason } : {}),
  })
}

export function notifyHostOpenLoc(parentOrigin: string, locId: string): void {
  postToHost(parentOrigin, {
    type: HOST_OPEN_LOC_MESSAGE,
    locId,
    hostProtocol: HOST_PROTOCOL_VERSION,
  })
}

export function attachHostListener(
  parentOrigin: string,
  handlers: {
    onGpkg: (payload: HostGpkgPayload) => void
    onMutated?: (locId: string | null, reason?: string) => void
    onOpenLoc?: (locId: string) => void
  },
): () => void {
  const listener = (event: MessageEvent) => {
    if (event.origin !== parentOrigin) return
    const data = event.data
    if (!data || typeof data !== 'object') return
    const msg = data as Record<string, unknown>
    const protocol = typeof msg.hostProtocol === 'number' ? msg.hostProtocol : 0

    if (msg.type === HOST_GPKG_MESSAGE) {
      if (protocol && protocol < HOST_PROTOCOL_VERSION) return
      const gpkgHandle = msg.gpkgHandle
      const parentHandle = msg.parentHandle
      if (!gpkgHandle || !parentHandle || typeof gpkgHandle !== 'object') return
      const locId =
        typeof msg.locId === 'string' && msg.locId.trim() ? msg.locId.trim() : null
      const tilesHandle = msg.tilesHandle
      handlers.onGpkg({
        gpkgHandle: gpkgHandle as FileSystemFileHandle,
        parentHandle: parentHandle as FileSystemDirectoryHandle,
        tilesHandle:
          tilesHandle && typeof tilesHandle === 'object'
            ? (tilesHandle as FileSystemDirectoryHandle)
            : null,
        locId,
      })
      return
    }

    if (msg.type === HOST_MUTATED_MESSAGE) {
      const locId =
        typeof msg.locId === 'string' && msg.locId.trim() ? msg.locId.trim() : null
      const reason = typeof msg.reason === 'string' ? msg.reason : undefined
      handlers.onMutated?.(locId, reason)
      return
    }

    if (msg.type === HOST_OPEN_LOC_MESSAGE) {
      const locId = typeof msg.locId === 'string' ? msg.locId.trim() : ''
      if (locId) handlers.onOpenLoc?.(locId)
    }
  }
  window.addEventListener('message', listener)
  return () => window.removeEventListener('message', listener)
}