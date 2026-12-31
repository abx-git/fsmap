import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { SqljsAdapter } from '@ngageoint/geopackage'
import sqlWasmUrl from '@ngageoint/geopackage/dist/sql-wasm.wasm?url'
import './index.css'
import App from './App.tsx'

SqljsAdapter.setSqljsWasmLocateFile(() => sqlWasmUrl)

registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
