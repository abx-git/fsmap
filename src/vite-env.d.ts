/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_RBASE_EMBED_ORIGIN?: string
  readonly VITE_MAP_DIR?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface Window {
  showDirectoryPicker?: (options?: {
    id?: string
    mode?: 'read' | 'readwrite'
    startIn?: FileSystemHandle | string
  }) => Promise<FileSystemDirectoryHandle>
}
