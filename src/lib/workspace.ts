import type { WorkspaceFs } from './workspace-fs'

const IDB_NAME = 'fsmap-workspace'
const IDB_STORE = 'handles'
const IDB_KEY = 'root-directory'

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function'
}

export async function pickWorkspaceDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!supportsDirectoryPicker() || !window.showDirectoryPicker) return null
  try {
    return await window.showDirectoryPicker({ mode: 'readwrite', id: 'fsmap-root' })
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

export async function persistRootHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openIdb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite')
    tx.objectStore(IDB_STORE).put(handle, IDB_KEY)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

export async function loadRootHandle(): Promise<FileSystemDirectoryHandle | null> {
  const db = await openIdb()
  const handle = await new Promise<FileSystemDirectoryHandle | null>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly')
    const req = tx.objectStore(IDB_STORE).get(IDB_KEY)
    req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle | undefined) ?? null)
    req.onerror = () => reject(req.error)
  })
  db.close()
  return handle
}

export async function queryWriteAccess(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const withPerm = handle as FileSystemDirectoryHandle & {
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

export async function queryReadAccess(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const withPerm = handle as FileSystemDirectoryHandle & {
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

function splitPath(relativePath: string): string[] {
  return relativePath.replace(/\\/g, '/').split('/').filter((part) => part && part !== '.')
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

export function workspaceFromHandle(handle: FileSystemDirectoryHandle): WorkspaceFs {
  return {
    kind: 'handle',
    name: handle.name,
    rootHandle: handle,
    async readText(relPath) {
      const blob = await this.readBlob(relPath)
      return blob ? blob.text() : null
    },
    async readBlob(relPath) {
      try {
        const parts = splitPath(relPath)
        const name = parts.pop()
        if (!name) return null
        const dir = await directoryAt(handle, parts)
        const file = await (await dir.getFileHandle(name)).getFile()
        return file
      } catch {
        return null
      }
    },
    async listNames(relPath) {
      try {
        const dir = relPath ? await directoryAt(handle, splitPath(relPath)) : handle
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
      try {
        if (!relPath) return true
        await directoryAt(handle, splitPath(relPath))
        return true
      } catch {
        return false
      }
    },
    async writeText(relPath, contents) {
      const parts = splitPath(relPath)
      const name = parts.pop()
      if (!name) throw new Error('Ungültiger Pfad.')
      const dir = await directoryAt(handle, parts)
      const file = await dir.getFileHandle(name, { create: true })
      const writable = await file.createWritable()
      await writable.write(contents)
      await writable.close()
    },
    async writeBlob(relPath, contents) {
      const parts = splitPath(relPath)
      const name = parts.pop()
      if (!name) throw new Error('Ungültiger Pfad.')
      const dir = await directoryAt(handle, parts)
      const file = await dir.getFileHandle(name, { create: true })
      const writable = await file.createWritable()
      await writable.write(contents)
      await writable.close()
    },
    async mkdir(relPath) {
      const parts = splitPath(relPath)
      if (!parts.length) return
      let current = handle
      for (const part of parts) {
        current = await current.getDirectoryHandle(part, { create: true })
      }
    },
  }
}

export function workspaceFromHttp(baseUrl: string, name: string, files: string[]): WorkspaceFs {
  const prefix = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  const fileSet = new Set(files)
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
    name,
    rootHandle: null,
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

export async function loadSampleWorkspace(): Promise<WorkspaceFs> {
  const base = `${import.meta.env.BASE_URL}sample-workspace/`
  const response = await fetch(`${base}manifest.json`)
  if (!response.ok) {
    throw new Error('Beispiel-Workspace konnte nicht geladen werden.')
  }
  const manifest = (await response.json()) as { rootName?: string; files?: string[] }
  return workspaceFromHttp(base, manifest.rootName || 'Beispiel-Flugplatz', manifest.files ?? [])
}
