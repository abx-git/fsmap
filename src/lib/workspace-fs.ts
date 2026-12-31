export type DirEntry = {
  name: string
  kind: 'file' | 'directory'
}

export type WorkspaceFs = {
  kind: 'handle' | 'http'
  name: string
  rootHandle: FileSystemDirectoryHandle | null
  readText(relPath: string): Promise<string | null>
  readBlob(relPath: string): Promise<Blob | null>
  listNames(relPath: string): Promise<DirEntry[]>
  existsDir(relPath: string): Promise<boolean>
  writeText?(relPath: string, contents: string): Promise<void>
  writeBlob?(relPath: string, contents: Blob): Promise<void>
  mkdir?(relPath: string): Promise<void>
}
