export type DirEntry = {
  name: string
  kind: 'file' | 'directory'
}

export type WorkspaceFs = {
  kind: 'gpkg' | 'http'
  /** Anzeigename (GeoPackage-Dateiname). */
  name: string
  gpkgName: string
  sidecarName: string
  /** Ordner neben der GeoPackage (Sidecar, optionale relative Kacheln). */
  rootHandle: FileSystemDirectoryHandle | null
  gpkgHandle: FileSystemFileHandle | null
  /** Optionales separates XYZ-Kachelverzeichnis (Entlastung der GPKG). */
  tilesRootHandle: FileSystemDirectoryHandle | null
  readText(relPath: string): Promise<string | null>
  readBlob(relPath: string): Promise<Blob | null>
  listNames(relPath: string): Promise<DirEntry[]>
  existsDir(relPath: string): Promise<boolean>
  writeText?(relPath: string, contents: string): Promise<void>
  writeBlob?(relPath: string, contents: Blob): Promise<void>
}
