import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const appName = 'fsmap Lageplan'
const appShortName = 'fsmap'
const basePath = process.env.BASE_PATH ?? process.env.VITE_BASE_PATH ?? '/'
const baseWithSlash = basePath.endsWith('/') ? basePath : `${basePath}/`
const icon = (file: string) => `${baseWithSlash}${file}`

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      scope: baseWithSlash,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: baseWithSlash,
        name: appName,
        short_name: appShortName,
        description:
          'Offline-Lageplan mit lokalen XYZ-Kacheln, GeoJSON-Ebenen und r-base-Kopplung.',
        theme_color: '#115e59',
        background_color: '#e8efe8',
        display: 'standalone',
        start_url: baseWithSlash,
        scope: baseWithSlash,
        lang: 'de',
        icons: [
          {
            src: icon('pwa-192x192.png'),
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: icon('pwa-512x512.png'),
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: icon('pwa-512x512.png'),
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2,geojson,gpkg,txt,wasm}'],
        navigateFallback: `${baseWithSlash}index.html`,
        navigateFallbackDenylist: [/\/embed\.html/],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, 'index.html'),
        embed: path.resolve(import.meta.dirname, 'embed.html'),
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 3851,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 3851,
    strictPort: true,
  },
})
