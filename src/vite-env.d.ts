/// <reference types="vite/client" />

declare module '*?url' {
  const url: string
  export default url
}
/// <reference types="vite-plugin-pwa/client" />

declare module 'virtual:pwa-register' {
  export function registerSW(options?: { immediate?: boolean }): (reload?: boolean) => void
}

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
