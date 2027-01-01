import type { WorkspaceFs } from './workspace-fs'
import { sidecarNameForGpkg } from './gpkg-sidecar'

const IDB_NAME = 'fsmap-gpkg'
const IDB_STORE = 'handles'
const IDB_GPKG = 'gpkg-file'
const IDB_PARENT = 'parent-dir'
const IDB_TILES = 'tiles-dir'

export function supportsFilePicker(): boolean {
  return typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function'
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function'
}

/** Prüft, ob `fileName` direkt in diesem Ordner liegt. */
export async function directoryContainsFile(
  dir: FileSystemDirectoryHandle,
  fileName: string,
): Promise<boolean> {
  try {
    await dir.getFileHandle(fileName)
    return true
  } catch {
    return false
  }
}

export async function tryGetParentForGpkg(
  gpkg: FileSystemFileHandle,
): Promise<FileSystemDirectoryHandle | null> {
  const withParent = gpkg as FileSystemFileHandle & {
    getParent?: () => Promise<FileSystemDirectoryHandle>
  }
  if (typeof withParent.getParent !== 'function') return null
  try {
    const parent = await withParent.getParent()
    if (parent && (await directoryContainsFile(parent, gpkg.name))) {
      return parent
    }
  } catch {
    return null
  }
  return null
}

/** Ordner wählen, in dem `gpkg.name` liegt (Sidecar-Zugriff). */
export async function pickParentDirectoryForGpkgFile(
  gpkg: FileSystemFileHandle,
  mode: 'read' | 'readwrite' = 'readwrite',
): Promise<FileSystemDirectoryHandle> {
  if (!supportsDirectoryPicker() || !window.showDirectoryPicker) {
    throw new Error(
      'Ordnerzugriff nötig für die Sidecar-Datei — Ihr Browser bietet keinen Ordnerdialog.',
    )
  }
  const parent = await window.showDirectoryPicker({
    id: 'fsmap-gpkg-parent',
    mode,
  })
  if (!(await directoryContainsFile(parent, gpkg.name))) {
    throw new Error(
      `Im gewählten Ordner liegt nicht „${gpkg.name}“. Bitte denselben Ordner wie bei der GeoPackage wählen.`,
    )
  }
  return parent
}

export async function pickGpkgFileHandle(): Promise<FileSystemFileHandle | null> {
  if (!supportsFilePicker() || !window.showOpenFilePicker) return null
  try {
    const [gpkg] = await window.showOpenFilePicker({
      id: 'fsmap-gpkg-open',
      multiple: false,
      types: [
        {
          description: 'GeoPackage',
          accept: { 'application/geopackage+sqlite3': ['.gpkg'] },
        },
      ],
    })
    return gpkg
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null
    throw err
  }
}

export async function pickGeoPackageFile(): Promise<{
  gpkg: FileSystemFileHandle
  parent: FileSystemDirectoryHandle
} | null> {
  const gpkg = await pickGpkgFileHandle()
  if (!gpkg) return null
  const parent =
    (await tryGetParentForGpkg(gpkg)) ??
    (await pickParentDirectoryForGpkgFile(gpkg, 'readwrite'))
  return { gpkg, parent }
}

export async function pickTilesDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!supportsDirectoryPicker() || !window.showDirectoryPicker) return null
  try {
    return await window.showDirectoryPicker({
      mode: 'read',
      id: 'fsmap-tiles',
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null
    throw err
  }
}

export async function requestHandleWritePermission(
  handle: FileSystemHandle,
  label: string,
): Promise<void> {
  const withPerm = handle as FileSystemHandle & {
    queryPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>
    requestPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>
  }
  if (!withPerm.requestPermission) return
  const current = withPerm.queryPermission
    ? await withPerm.queryPermission({ mode: 'readwrite' })
    : 'prompt'
  if (current === 'granted') return
  const next = await withPerm.requestPermission({ mode: 'readwrite' })
  if (next !== 'granted') {
    throw new Error(`Schreibzugriff für ${label} wurde verweigert — Sidecar und GeoPackage können nicht gespeichert werden.`)
  }
}

/** Ordner für neues Projekt (Sidecar + Datei im selben Verzeichnis). */
export async function pickNewProjectDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!supportsDirectoryPicker() || !window.showDirectoryPicker) return null
  try {
    return await window.showDirectoryPicker({
      id: 'fsmap-new-project-dir',
      mode: 'readwrite',
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null
    throw err
  }
}

function normalizeGpkgFileName(name: string): string {
  const trimmed = name.trim() || 'lageplan'
  return trimmed.toLowerCase().endsWith('.gpkg') ? trimmed : `${trimmed}.gpkg`
}

export async function createGpkgFileInDirectory(
  parent: FileSystemDirectoryHandle,
  fileName: string,
): Promise<FileSystemFileHandle> {
  const safeName = normalizeGpkgFileName(fileName)
  await requestHandleWritePermission(parent, 'Projektordner')
  const gpkg = await parent.getFileHandle(safeName, { create: true })
  await requestHandleWritePermission(gpkg, safeName)
  return gpkg
}

export async function ensureGpkgWorkspaceWriteAccess(fs: WorkspaceFs): Promise<void> {
  if (fs.kind !== 'gpkg' || !fs.rootHandle || !fs.gpkgHandle) {
    throw new Error('Schreibzugriff nur für lokale GeoPackage-Projekte.')
  }
  await requestHandleWritePermission(fs.rootHandle, 'Projektordner')
  await requestHandleWritePermission(fs.gpkgHandle, fs.gpkgName)
}

export async function pickNewGeoPackageFile(
  suggestedName = 'lageplan.gpkg',
): Promise<FileSystemFileHandle | null> {
  if (!supportsFilePicker() || !window.showSaveFilePicker) return null
  const safeName = normalizeGpkgFileName(suggestedName)
  try {
    return await window.showSaveFilePicker({
      id: 'fsmap-gpkg-create',
      suggestedName: safeName,
      types: [
        {
          description: 'GeoPackage',
          accept: { 'application/geopackage+sqlite3': ['.gpkg'] },
        },
      ],
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null
    throw err
  }
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function persistGpkgSession(handles: {
  gpkg: FileSystemFileHandle
  parent: FileSystemDirectoryHandle
  tiles?: FileSystemDirectoryHandle | null
}): Promise<void> {
  const db = await openIdb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite')
    const store = tx.objectStore(IDB_STORE)
    store.put(handles.gpkg, IDB_GPKG)
    store.put(handles.parent, IDB_PARENT)
    if (handles.tiles) store.put(handles.tiles, IDB_TILES)
    else store.delete(IDB_TILES)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

export async function loadGpkgSession(): Promise<{
  gpkg: FileSystemFileHandle
  parent: FileSystemDirectoryHandle
  tiles: FileSystemDirectoryHandle | null
} | null> {
  const db = await openIdb()
  const result = await new Promise<{
    gpkg: FileSystemFileHandle | null
    parent: FileSystemDirectoryHandle | null
    tiles: FileSystemDirectoryHandle | null
  }>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly')
    const store = tx.objectStore(IDB_STORE)
    const gpkgReq = store.get(IDB_GPKG)
    const parentReq = store.get(IDB_PARENT)
    const tilesReq = store.get(IDB_TILES)
    let gpkg: FileSystemFileHandle | null = null
    let parent: FileSystemDirectoryHandle | null = null
    let tiles: FileSystemDirectoryHandle | null = null
    let pending = 3
    const done = () => {
      pending -= 1
      if (pending === 0) resolve({ gpkg, parent, tiles })
    }
    gpkgReq.onsuccess = () => {
      gpkg = (gpkgReq.result as FileSystemFileHandle | undefined) ?? null
      done()
    }
    parentReq.onsuccess = () => {
      parent = (parentReq.result as FileSystemDirectoryHandle | undefined) ?? null
      done()
    }
    tilesReq.onsuccess = () => {
      tiles = (tilesReq.result as FileSystemDirectoryHandle | undefined) ?? null
      done()
    }
    tx.onerror = () => reject(tx.error)
  })
  db.close()
  if (!result.gpkg || !result.parent) return null
  return { gpkg: result.gpkg, parent: result.parent, tiles: result.tiles }
}

async function directoryAt(
  root: FileSystemDirectoryHandle,
  parts: string[],
): Promise<FileSystemDirectoryHandle> {
  let current = root
  for (const part of parts) {
    current = await current.getDirectoryHandle(part)
  }
  return current
}

function splitPath(relativePath: string): string[] {
  return relativePath.replace(/\\/g, '/').split('/').filter((part) => part && part !== '.')
}

async function readBlobFromDir(
  root: FileSystemDirectoryHandle,
  relPath: string,
): Promise<Blob | null> {
  try {
    const parts = splitPath(relPath)
    const name = parts.pop()
    if (!name) return null
    const dir = parts.length ? await directoryAt(root, parts) : root
    const file = await (await dir.getFileHandle(name)).getFile()
    return file
  } catch {
    return null
  }
}

async function writeBlobToDir(
  root: FileSystemDirectoryHandle,
  relPath: string,
  contents: Blob,
): Promise<void> {
  const parts = splitPath(relPath)
  const name = parts.pop()
  if (!name) throw new Error('Ungültiger Pfad.')
  const dir = parts.length ? await directoryAt(root, parts) : root
  const file = await dir.getFileHandle(name, { create: true })
  const writable = await file.createWritable()
  await writable.write(contents)
  await writable.close()
}

async function writeTextToDir(
  root: FileSystemDirectoryHandle,
  relPath: string,
  contents: string,
): Promise<void> {
  await writeBlobToDir(root, relPath, new Blob([contents], { type: 'application/json' }))
}

export function workspaceFromGpkgHandles(options: {
  gpkg: FileSystemFileHandle
  parent: FileSystemDirectoryHandle
  tiles?: FileSystemDirectoryHandle | null
}): WorkspaceFs {
  const gpkgName = options.gpkg.name
  const sidecarName = sidecarNameForGpkg(gpkgName)
  const tilesRoot = options.tiles ?? null

  return {
    kind: 'gpkg',
    name: gpkgName,
    gpkgName,
    sidecarName,
    rootHandle: options.parent,
    gpkgHandle: options.gpkg,
    tilesRootHandle: tilesRoot,
    async readText(relPath) {
      const blob = await this.readBlob(relPath)
      return blob ? blob.text() : null
    },
    async readBlob(relPath) {
      const norm = relPath.replace(/\\/g, '/')
      if (norm === gpkgName || norm === '@gpkg') {
        return options.gpkg.getFile()
      }
      if (norm === sidecarName || norm === '@sidecar') {
        return readBlobFromDir(options.parent, sidecarName)
      }
      if (norm.startsWith('tiles/') && tilesRoot) {
        return readBlobFromDir(tilesRoot, norm.slice('tiles/'.length))
      }
      if (norm.startsWith('tiles/')) {
        return readBlobFromDir(options.parent, norm)
      }
      return readBlobFromDir(options.parent, norm)
    },
    async listNames(relPath) {
      const norm = relPath.replace(/\\/g, '/')
      if (norm.startsWith('tiles/') && tilesRoot) {
        const inner = norm.slice('tiles/'.length)
        const dir = inner ? await directoryAt(tilesRoot, splitPath(inner)) : tilesRoot
        const out: { name: string; kind: 'file' | 'directory' }[] = []
        for await (const [name, child] of dir.entries()) {
          out.push({ name, kind: child.kind })
        }
        return out
      }
      try {
        const dir = norm ? await directoryAt(options.parent, splitPath(norm)) : options.parent
        const out: { name: string; kind: 'file' | 'directory' }[] = []
        for await (const [name, child] of dir.entries()) {
          out.push({ name, kind: child.kind })
        }
        return out
      } catch {
        return []
      }
    },
    async existsDir(relPath) {
      const norm = relPath.replace(/\\/g, '/')
      if (!norm) return true
      if (norm === 'tiles' && tilesRoot) return true
      try {
        await directoryAt(norm.startsWith('tiles/') && tilesRoot ? tilesRoot : options.parent, splitPath(norm.replace(/^tiles\//, '')))
        return true
      } catch {
        return false
      }
    },
    async writeText(relPath, contents) {
      const norm = relPath.replace(/\\/g, '/')
      if (norm === sidecarName || norm === '@sidecar') {
        await writeTextToDir(options.parent, sidecarName, contents)
        return
      }
      throw new Error(`Schreiben nicht erlaubt: ${relPath}`)
    },
    async writeBlob(relPath, contents) {
      const norm = relPath.replace(/\\/g, '/')
      if (norm === gpkgName || norm === '@gpkg') {
        const writable = await options.gpkg.createWritable()
        await writable.write(contents)
        await writable.close()
        return
      }
      throw new Error(`Schreiben nicht erlaubt: ${relPath}`)
    },
  }
}

export function workspaceFromGpkgHttp(
  baseUrl: string,
  gpkgName: string,
  files: string[],
): WorkspaceFs {
  const prefix = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  const fileSet = new Set(files)
  const sidecarName = sidecarNameForGpkg(gpkgName)
  const dirs = new Set<string>()
  for (const file of files) {
    const parts = splitPath(file)
    parts.pop()
    let built = ''
    for (const part of parts) {
      built = built ? `${built}/${part}` : part
      dirs.add(built)
    }
  }

  return {
    kind: 'http',
    name: gpkgName,
    gpkgName,
    sidecarName,
    rootHandle: null,
    gpkgHandle: null,
    tilesRootHandle: null,
    async readText(relPath) {
      const blob = await this.readBlob(relPath)
      return blob ? blob.text() : null
    },
    async readBlob(relPath) {
      const path = splitPath(relPath).join('/')
      if (!fileSet.has(path)) return null
      const response = await fetch(`${prefix}${path}`)
      if (!response.ok) return null
      return response.blob()
    },
    async listNames(relPath) {
      const prefixPath = splitPath(relPath).join('/')
      const seen = new Map<string, 'file' | 'directory'>()
      for (const file of files) {
        if (prefixPath && file !== prefixPath && !file.startsWith(`${prefixPath}/`)) continue
        const rest = prefixPath ? file.slice(prefixPath.length).replace(/^\//, '') : file
        if (!rest) continue
        const [head, ...tail] = rest.split('/')
        if (!head) continue
        seen.set(head, tail.length ? 'directory' : 'file')
      }
      return [...seen.entries()].map(([name, kind]) => ({ name, kind }))
    },
    async existsDir(relPath) {
      const path = splitPath(relPath).join('/')
      if (!path) return true
      return dirs.has(path)
    },
  }
}

export async function queryWriteAccess(
  handle: FileSystemDirectoryHandle | FileSystemFileHandle,
): Promise<boolean> {
  const withPerm = handle as FileSystemHandle & {
    queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>
    requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>
  }
  if (!withPerm.queryPermission) return true
  try {
    const state = await withPerm.queryPermission({ mode: 'readwrite' })
    if (state === 'granted') return true
    if (withPerm.requestPermission) {
      return (await withPerm.requestPermission({ mode: 'readwrite' })) === 'granted'
    }
  } catch {
    return false
  }
  return false
}

export async function queryReadAccess(
  handle: FileSystemDirectoryHandle | FileSystemFileHandle,
): Promise<boolean> {
  const withPerm = handle as FileSystemHandle & {
    queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>
    requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>
  }
  if (!withPerm.queryPermission) return true
  try {
    const state = await withPerm.queryPermission({ mode: 'read' })
    if (state === 'granted') return true
    if (withPerm.requestPermission) {
      return (await withPerm.requestPermission({ mode: 'read' })) === 'granted'
    }
  } catch {
    return false
  }
  return false
}

export async function loadSampleGpkgWorkspace(): Promise<WorkspaceFs> {
  const base = `${import.meta.env.BASE_URL}sample/`
  const response = await fetch(`${base}manifest.json`)
  if (!response.ok) throw new Error('Beispiel-GeoPackage konnte nicht geladen werden.')
  const manifest = (await response.json()) as { gpkg?: string; files?: string[] }
  const gpkgName = manifest.gpkg?.trim() || 'flugplatz.gpkg'
  return workspaceFromGpkgHttp(base, gpkgName, manifest.files ?? [])
}