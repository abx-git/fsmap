import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { Context, SqljsAdapter } from '@ngageoint/geopackage'
import sqlWasmUrl from '@ngageoint/geopackage/dist/sql-wasm.wasm?url'
import './index.css'
import App from './App.tsx'
import { loadEmptyGeoPackageTemplateBytes } from './lib/gpkg/empty-template.ts'

SqljsAdapter.setSqljsWasmLocateFile(() => sqlWasmUrl)
Context.setupBrowserContext()

registerSW({ immediate: true })

const root = document.getElementById('root')!

void Context.initializeContext().then(async () => {
  await loadEmptyGeoPackageTemplateBytes().catch(() => undefined)
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
