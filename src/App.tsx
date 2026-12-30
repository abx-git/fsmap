import { useCallback, useEffect, useMemo, useState } from 'react'
import { FolderOpen, PanelRightClose, PanelRightOpen } from 'lucide-react'
import { DetailPanel } from './components/DetailPanel'
import { LayerControl } from './components/LayerControl'
import { MapCanvas } from './components/MapCanvas'
import { SearchBox } from './components/SearchBox'
import { Welcome } from './components/Welcome'
import {
  attachHostListener,
  notifyHostOpenLoc,
  notifyHostReady,
  parseEmbedBoot,
} from './lib/host-embed'
import { loadMapWorkspace, reloadRecord } from './lib/load-map'
import { collectHits, filterHits } from './lib/search'
import type { DatasetRecord, FeatureHit, LoadedMap } from './types'
import type { WorkspaceFs } from './lib/workspace-fs'
import {
  loadRootHandle,
  loadSampleWorkspace,
  persistRootHandle,
  pickWorkspaceDirectory,
  queryReadAccess,
  supportsDirectoryPicker,
  workspaceFromHandle,
} from './lib/workspace'

const embedBoot = parseEmbedBoot()

export default function App() {
  const embedMode = Boolean(embedBoot)
  const [fs, setFs] = useState<WorkspaceFs | null>(null)
  const [loaded, setLoaded] = useState<LoadedMap | null>(null)
  const [records, setRecords] = useState<Map<string, DatasetRecord>>(new Map())
  const [visibleLayers, setVisibleLayers] = useState<Record<string, boolean>>({})
  const [selectedLocId, setSelectedLocId] = useState<string | null>(null)
  const [focusLocId, setFocusLocId] = useState<string | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('Kein Workspace verbunden')
  const [waitingHost, setWaitingHost] = useState(embedMode)

  const hits = useMemo(
    () => (loaded ? collectHits(loaded.layers, records) : []),
    [loaded, records],
  )
  const filtered = useMemo(() => filterHits(hits, query), [hits, query])

  const applyLoaded = useCallback((nextFs: WorkspaceFs, next: LoadedMap, locId?: string | null) => {
    setFs(nextFs)
    setLoaded(next)
    setRecords(new Map(next.records))
    const vis: Record<string, boolean> = {}
    for (const layer of next.layers) vis[layer.config.id] = layer.config.visible
    setVisibleLayers(vis)
    setStatus(`${nextFs.name} · ${next.layers.length} Ebenen · ${next.records.size} Datensätze`)
    setError(next.warnings[0] ?? null)
    if (locId) {
      setSelectedLocId(locId)
      setFocusLocId(locId)
      setPanelOpen(true)
    }
  }, [])

  const openWorkspace = useCallback(
    async (nextFs: WorkspaceFs, locId?: string | null) => {
      setBusy(true)
      setError(null)
      try {
        const next = await loadMapWorkspace(nextFs)
        applyLoaded(nextFs, next, locId)
        setWaitingHost(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setBusy(false)
      }
    },
    [applyLoaded],
  )

  const refreshLoc = useCallback(
    async (locId: string | null) => {
      if (!fs) return
      if (!locId) {
        const next = await loadMapWorkspace(fs)
        setLoaded(next)
        setRecords(new Map(next.records))
        return
      }
      const record = await reloadRecord(fs, locId)
      setRecords((prev) => {
        const copy = new Map(prev)
        if (record) copy.set(locId, record)
        else copy.delete(locId)
        return copy
      })
    },
    [fs],
  )

  useEffect(() => {
    if (!embedBoot) {
      void (async () => {
        const restored = await loadRootHandle()
        if (restored && (await queryReadAccess(restored))) {
          await openWorkspace(workspaceFromHandle(restored))
        }
      })()
      return
    }

    notifyHostReady(embedBoot.parentOrigin)
    return attachHostListener(embedBoot.parentOrigin, {
      onRoot: (handle, locId) => {
        void persistRootHandle(handle)
        void openWorkspace(workspaceFromHandle(handle), locId ?? embedBoot.locId)
      },
      onMutated: (locId) => {
        void refreshLoc(locId)
      },
      onOpenLoc: (locId) => {
        setSelectedLocId(locId)
        setFocusLocId(locId)
        setPanelOpen(true)
      },
    })
  }, [openWorkspace, refreshLoc])

  const handlePick = async () => {
    try {
      const handle = await pickWorkspaceDirectory()
      if (!handle) return
      await persistRootHandle(handle)
      await openWorkspace(workspaceFromHandle(handle))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const handleSample = async () => {
    try {
      const sample = await loadSampleWorkspace()
      await openWorkspace(sample)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const selectLoc = (locId: string) => {
    setSelectedLocId(locId)
    setFocusLocId(locId)
    setPanelOpen(true)
    if (embedBoot) notifyHostOpenLoc(embedBoot.parentOrigin, locId)
  }

  const pickHit = (hit: FeatureHit) => {
    setQuery('')
    selectLoc(hit.locId)
  }

  if (!loaded || !fs) {
    if (embedMode) {
      return (
        <div className="flex h-full items-center justify-center bg-[#e8efe8] p-6 text-sm text-zinc-700">
          {error
            ? error
            : waitingHost
              ? 'Warte auf Workspace-Handle vom Host…'
              : 'Karte wird geladen…'}
        </div>
      )
    }
    return (
      <Welcome
        canPick={supportsDirectoryPicker()}
        busy={busy}
        error={error}
        onPick={() => void handlePick()}
        onSample={() => void handleSample()}
      />
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-zinc-100">
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-zinc-200 bg-white px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-zinc-900">{loaded.config.title}</p>
          <p className="truncate text-[11px] text-zinc-500">{status}</p>
        </div>
        {!embedMode && (
          <button
            type="button"
            onClick={() => void handlePick()}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Ordner
          </button>
        )}
        <button
          type="button"
          onClick={() => setPanelOpen((open) => !open)}
          className="inline-flex items-center gap-1 rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
        >
          {panelOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
          Details
        </button>
      </header>

      {error && (
        <p className="shrink-0 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
          {error}
        </p>
      )}

      <div className="relative flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <MapCanvas
            fs={fs}
            loaded={loaded}
            visibleLayers={visibleLayers}
            records={records}
            selectedLocId={selectedLocId}
            focusLocId={focusLocId}
            panelOpen={panelOpen && Boolean(selectedLocId)}
            onSelectLoc={selectLoc}
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex flex-col gap-2 p-3 md:flex-row md:items-start md:justify-between">
            <SearchBox query={query} hits={filtered} onQuery={setQuery} onPick={pickHit} />
            <LayerControl
              layers={loaded.layers.map((layer) => layer.config)}
              visible={visibleLayers}
              onToggle={(id) =>
                setVisibleLayers((prev) => ({ ...prev, [id]: prev[id] === false }))
              }
            />
          </div>
        </div>

        {panelOpen && selectedLocId && (
          <div className="absolute inset-y-0 right-0 z-[1200] w-full shadow-xl md:static md:z-auto md:w-[24rem] md:shadow-none">
            <DetailPanel
              key={selectedLocId}
              locId={selectedLocId}
              record={records.get(selectedLocId)}
              fs={fs}
              onClose={() => setPanelOpen(false)}
              onHostMutated={() => void refreshLoc(selectedLocId)}
            />
          </div>
        )}
      </div>
    </div>
  )
}
