import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FolderOpen, PanelRightClose, PanelRightOpen } from 'lucide-react'
import { DetailPanel } from './components/DetailPanel'
import { BasemapControl } from './components/BasemapControl'
import { LayerManagePanel } from './components/LayerManagePanel'
import { MapCanvas } from './components/MapCanvas'
import { SearchBox } from './components/SearchBox'
import { Welcome } from './components/Welcome'
import {
  attachHostListener,
  notifyHostOpenLoc,
  notifyHostMutated,
  notifyHostReady,
  parseEmbedBoot,
} from './lib/host-embed'
import {
  appendFeatureToLayer,
  ensureEmptyLayerTable,
  newLayerConfig,
  removeFeatureFromLayers,
  updateFeatureGeometry,
  updateFeatureMetadata,
  writeMapConfigLayers,
  type DrawTool,
} from './lib/layer-data'
import { geoJsonFromLeafletLayer } from './lib/map-geometry'
import { basemapAfterCrsChange } from './lib/map-crs'
import {
  patchMapConfigBasemap,
  patchMapConfigCrs,
  patchMapConfigPlanImage,
  storePlanImageFile,
} from './lib/save-map-config'
import { LayerCreateDialog } from './components/LayerCreateDialog'
import type { FlatMeta, LayerKind } from './types'
import L from 'leaflet'
import { queryWriteAccess } from './lib/workspace'
import { loadMapWorkspace, reloadRecord } from './lib/load-map'
import { collectHits, filterHits } from './lib/search'
import type {
  BasemapId,
  CrsName,
  DatasetRecord,
  FeatureHit,
  LoadedMap,
  PlanImageConfig,
} from './types'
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
  const [basemap, setBasemap] = useState<BasemapId>('osm')
  const [localTiles, setLocalTiles] = useState(false)
  const [savingBasemap, setSavingBasemap] = useState(false)
  const [localTilesAvailable, setLocalTilesAvailable] = useState<boolean | undefined>(undefined)
  const [configPath, setConfigPath] = useState<string | null>(null)
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null)
  const [drawTool, setDrawTool] = useState<DrawTool>(null)
  const [dataBusy, setDataBusy] = useState(false)
  const [writeAccess, setWriteAccess] = useState(false)
  const [layerDialogOpen, setLayerDialogOpen] = useState(false)

  const hits = useMemo(
    () => (loaded ? collectHits(loaded.layers, records) : []),
    [loaded, records],
  )
  const filtered = useMemo(() => filterHits(hits, query), [hits, query])

  const applyLoaded = useCallback(async (nextFs: WorkspaceFs, next: LoadedMap, locId?: string | null) => {
    setFs(nextFs)
    if (nextFs.rootHandle) {
      setWriteAccess(await queryWriteAccess(nextFs.rootHandle))
    } else {
      setWriteAccess(false)
    }
    setLoaded(next)
    setRecords(new Map(next.records))
    const vis: Record<string, boolean> = {}
    for (const layer of next.layers) vis[layer.config.id] = layer.config.visible
    setVisibleLayers(vis)
    setBasemap(next.config.basemap)
    setLocalTiles(next.config.localTiles)
    setConfigPath(next.configPath)
    setActiveLayerId((prev) => {
      if (prev && next.layers.some((l) => l.config.id === prev)) return prev
      return next.layers[0]?.config.id ?? null
    })
    setDrawTool(null)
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
        await applyLoaded(nextFs, next, locId)
        setWaitingHost(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setBusy(false)
      }
    },
    [applyLoaded],
  )

  const loadedRef = useRef(loaded)
  loadedRef.current = loaded

  const refreshLoc = useCallback(
    async (locId: string | null) => {
      if (!fs) return
      if (!locId) {
        const next = await loadMapWorkspace(fs)
        setLoaded(next)
        setRecords(new Map(next.records))
        return
      }
      const record = await reloadRecord(fs, locId, loadedRef.current ?? undefined)
      setRecords((prev) => {
        const copy = new Map(prev)
        if (record) copy.set(locId, record)
        else copy.delete(locId)
        return copy
      })
    },
    [fs],
  )

  const openWorkspaceRef = useRef(openWorkspace)
  const refreshLocRef = useRef(refreshLoc)
  openWorkspaceRef.current = openWorkspace
  refreshLocRef.current = refreshLoc

  useEffect(() => {
    if (!embedBoot) {
      void (async () => {
        const restored = await loadRootHandle()
        if (restored && (await queryReadAccess(restored))) {
          await openWorkspaceRef.current(workspaceFromHandle(restored))
        }
      })()
      return
    }

    notifyHostReady(embedBoot.parentOrigin)
    return attachHostListener(embedBoot.parentOrigin, {
      onRoot: (handle, locId) => {
        void (async () => {
          const withPerm = handle as FileSystemDirectoryHandle & {
            requestPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>
          }
          if (withPerm.requestPermission) {
            await withPerm.requestPermission({ mode: 'readwrite' })
          }
          await persistRootHandle(handle)
          await openWorkspaceRef.current(
            workspaceFromHandle(handle),
            locId ?? embedBoot.locId,
          )
        })()
      },
      onMutated: (locId, reason) => {
        if (reason === 'basemap' || reason === 'projection') return
        void refreshLocRef.current(locId)
      },
      onOpenLoc: (locId) => {
        selectLoc(locId, { focus: true })
      },
    })
  }, [])

  const handlePick = async () => {
    try {
      const handle = await pickWorkspaceDirectory()
      if (!handle) return
      const withPerm = handle as FileSystemDirectoryHandle & {
        requestPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>
      }
      if (withPerm.requestPermission) {
        await withPerm.requestPermission({ mode: 'readwrite' })
      }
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

  const selectLoc = (locId: string, options?: { focus?: boolean }) => {
    setDrawTool(null)
    setSelectedLocId(locId)
    setFocusLocId(options?.focus ? locId : null)
    setPanelOpen(true)
    if (embedBoot) notifyHostOpenLoc(embedBoot.parentOrigin, locId)
  }

  const pickHit = (hit: FeatureHit) => {
    setQuery('')
    selectLoc(hit.locId, { focus: true })
  }

  const canPersistBasemap = Boolean(
    fs && fs.kind === 'handle' && fs.writeText && writeAccess && configPath && loaded,
  )
  const canEditData = canPersistBasemap

  const reloadWorkspace = useCallback(async () => {
    if (!fs) return
    const next = await loadMapWorkspace(fs)
    await applyLoaded(fs, next)
  }, [fs, applyLoaded])

  const handleAddLayer = () => {
    if (!canEditData || !fs || !loaded || !configPath) {
      setError(
        writeAccess
          ? 'Ebene anlegen: Workspace mit Schreibzugriff erforderlich.'
          : 'Ebene anlegen: Bitte Schreibzugriff für den Workspace erlauben (Browser-Abfrage oder Ordner neu wählen).',
      )
      return
    }
    setLayerDialogOpen(true)
  }

  const submitNewLayer = (value: { label: string; type: LayerKind; idPrefix: string }) => {
    if (!fs || !loaded || !configPath) return
    void (async () => {
      setDataBusy(true)
      try {
        const configs = loaded.layers.map((l) => l.config)
        const created = newLayerConfig(configs, {
          label: value.label,
          type: value.type,
          idPrefix: value.idPrefix,
        })
        const mapDir = loaded.config.mapDir.replace(/^\/+|\/+$/g, '')
        if (fs.mkdir) await fs.mkdir(mapDir)
        const nextConfigs = [...configs, created]
        await writeMapConfigLayers(fs, configPath, nextConfigs, loaded.config.geopackage)
        await ensureEmptyLayerTable(fs, loaded.config, created)
        if (embedBoot) notifyHostMutated(embedBoot.parentOrigin, 'layer')
        setLayerDialogOpen(false)
        await reloadWorkspace()
        setActiveLayerId(created.id)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setDataBusy(false)
      }
    })()
  }

  const handleDeleteLayer = (layerId: string) => {
    if (!canEditData || !fs || !loaded || !configPath) return
  const layer = loaded.layers.find((l) => l.config.id === layerId)
    if (!layer) return
    if (
      !window.confirm(
        `Ebene „${layer.config.label}“ aus map.config.json entfernen?\n\nDie GeoPackage-Tabelle bleibt in ${loaded.config.geopackage ?? 'data.gpkg'} erhalten.`,
      )
    ) {
      return
    }
    void (async () => {
      setDataBusy(true)
      try {
        const nextConfigs = loaded.layers.map((l) => l.config).filter((l) => l.id !== layerId)
        await writeMapConfigLayers(fs, configPath, nextConfigs, loaded.config.geopackage)
        if (embedBoot) notifyHostMutated(embedBoot.parentOrigin, 'layer')
        await reloadWorkspace()
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setDataBusy(false)
      }
    })()
  }

  const handleSaveMetadata = useCallback(
    (locId: string, fields: Partial<FlatMeta>) => {
      if (!canEditData || !fs || !loaded) return
      void (async () => {
        setDataBusy(true)
        try {
          await updateFeatureMetadata(fs, loaded.config, locId, fields)
          if (embedBoot) notifyHostMutated(embedBoot.parentOrigin, locId)
          await reloadWorkspace()
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err))
        } finally {
          setDataBusy(false)
        }
      })()
    },
    [canEditData, embedBoot, fs, loaded, reloadWorkspace],
  )

  const handleGeometryEdited = useCallback(
    (locId: string, geometry: GeoJSON.Geometry) => {
      if (!canEditData || !fs || !loaded) return
      void (async () => {
        try {
          await updateFeatureGeometry(fs, loaded.config, locId, geometry)
          if (embedBoot) notifyHostMutated(embedBoot.parentOrigin, locId)
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err))
        }
      })()
    },
    [canEditData, fs, loaded],
  )

  const handleDrawCreated = (leafletLayer: L.Layer) => {
    if (!canEditData || !fs || !loaded || !configPath || !activeLayerId) return
    const geometry = geoJsonFromLeafletLayer(leafletLayer)
    if (!geometry) return
    void (async () => {
      setDataBusy(true)
      try {
        const locIds = [...records.keys(), ...loaded.layers.flatMap((l) =>
          l.geojson.features
            .map((f) => (f.properties?.locId as string | undefined)?.trim())
            .filter(Boolean),
        )] as string[]
        const { locId } = await appendFeatureToLayer(
          fs,
          loaded.config,
          activeLayerId,
          geometry,
          locIds,
        )
        if (embedBoot) notifyHostMutated(embedBoot.parentOrigin, locId)
        await reloadWorkspace()
        setSelectedLocId(locId)
        setFocusLocId(locId)
        setPanelOpen(true)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setDataBusy(false)
      }
    })()
  }

  const handleDeleteFeature = (locId: string) => {
    if (!canEditData || !fs || !loaded) return
    if (
      !window.confirm(
        `Objekt „${locId}“ aus der GeoPackage-Ebene entfernen?`,
      )
    ) {
      return
    }
    void (async () => {
      setDataBusy(true)
      try {
        await removeFeatureFromLayers(fs, loaded.config, locId)
        if (embedBoot) notifyHostMutated(embedBoot.parentOrigin, locId)
        await reloadWorkspace()
        setSelectedLocId(null)
        setPanelOpen(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setDataBusy(false)
      }
    })()
  }

  const applyViewBackground = (next: {
    crs: CrsName
    basemap: BasemapId
    localTiles: boolean
    planImage?: PlanImageConfig
  }) => {
    setBasemap(next.basemap)
    setLocalTiles(next.localTiles)
    setLoaded((prev) =>
      prev
        ? {
            ...prev,
            config: {
              ...prev.config,
              crs: next.crs,
              basemap: next.basemap,
              localTiles: next.localTiles,
              planImage:
                next.planImage !== undefined ? next.planImage : prev.config.planImage,
            },
          }
        : prev,
    )
  }

  const handleBasemapChange = (next: { basemap: BasemapId; localTiles: boolean }) => {
    if (!loaded) return
    const planImage =
      next.basemap === 'planImage'
        ? (loaded.config.planImage ?? { file: 'plan/plan.png' })
        : loaded.config.planImage
    applyViewBackground({
      crs: loaded.config.crs,
      basemap: next.basemap,
      localTiles: next.localTiles,
      planImage,
    })
    if (!canPersistBasemap || !fs || !configPath) return
    void (async () => {
      setSavingBasemap(true)
      try {
        await patchMapConfigBasemap(fs, configPath, loaded.config, next)
        if (embedBoot) notifyHostMutated(embedBoot.parentOrigin, 'basemap')
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setSavingBasemap(false)
      }
    })()
  }

  const persistPlanImage = (spec: PlanImageConfig) => {
    if (!loaded) return
    applyViewBackground({
      crs: loaded.config.crs,
      basemap: 'planImage',
      localTiles: false,
      planImage: spec,
    })
    if (!canPersistBasemap || !fs || !configPath) return
    void (async () => {
      setSavingBasemap(true)
      try {
        await patchMapConfigPlanImage(fs, configPath, loaded.config, spec)
        if (embedBoot) notifyHostMutated(embedBoot.parentOrigin, 'basemap')
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setSavingBasemap(false)
      }
    })()
  }

  const handlePlanImageFilePick = (file: File) => {
    if (!loaded || !fs) return
    if (!canPersistBasemap) {
      setError('Plan-Bild speichern: Schreibzugriff auf den Workspace nötig.')
      return
    }
    void (async () => {
      setSavingBasemap(true)
      try {
        const spec = await storePlanImageFile(fs, loaded.config.mapDir, file)
        persistPlanImage(spec)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setSavingBasemap(false)
      }
    })()
  }

  const handleCrsChange = (nextCrs: CrsName) => {
    if (!loaded || nextCrs === loaded.config.crs) return
    const nextBasemap = basemapAfterCrsChange(nextCrs, basemap, localTiles)
    applyViewBackground({
      crs: nextCrs,
      basemap: nextBasemap.basemap,
      localTiles: nextBasemap.localTiles,
      planImage: loaded.config.planImage,
    })
    if (!canPersistBasemap || !fs || !configPath) return
    void (async () => {
      setSavingBasemap(true)
      try {
        await patchMapConfigCrs(fs, configPath, loaded.config, nextCrs)
        if (embedBoot) notifyHostMutated(embedBoot.parentOrigin, 'projection')
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setSavingBasemap(false)
      }
    })()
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
      {!writeAccess && fs?.kind === 'handle' && (
        <p className="shrink-0 border-b border-sky-200 bg-sky-50 px-3 py-1.5 text-xs text-sky-900">
          Nur Lesezugriff — Basemap und Ebenen sind in der Vorschau änderbar; zum Speichern Schreibzugriff
          erlauben oder den Workspace-Ordner mit Schreibrechten erneut öffnen.
        </p>
      )}
      <LayerCreateDialog
        open={layerDialogOpen}
        busy={dataBusy}
        onCancel={() => setLayerDialogOpen(false)}
        onSubmit={submitNewLayer}
      />

      <div className="relative flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <MapCanvas
            fs={fs}
            loaded={loaded}
            basemap={basemap}
            localTiles={localTiles}
            visibleLayers={visibleLayers}
            records={records}
            selectedLocId={selectedLocId}
            focusLocId={focusLocId}
            panelOpen={panelOpen && Boolean(selectedLocId)}
            onSelectLoc={selectLoc}
            canEdit={canEditData}
            activeLayerId={activeLayerId}
            drawTool={drawTool}
            onDrawCreated={handleDrawCreated}
            onGeometryEdited={handleGeometryEdited}
            onLocalTilesAvailability={setLocalTilesAvailable}
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex flex-col gap-2 p-3 md:flex-row md:items-start md:justify-end md:flex-wrap">
            <div className="flex w-full flex-col gap-2 md:mr-auto md:max-w-md md:flex-1">
              <SearchBox query={query} hits={filtered} onQuery={setQuery} onPick={pickHit} />
            </div>
            <BasemapControl
              crs={loaded.config.crs}
              basemap={basemap}
              localTiles={localTiles}
              planImage={loaded.config.planImage}
              canPersist={canPersistBasemap}
              saving={savingBasemap}
              localTilesAvailable={localTilesAvailable}
              onChange={handleBasemapChange}
              onCrsChange={handleCrsChange}
              onPlanImageChange={persistPlanImage}
              onPlanImageFilePick={handlePlanImageFilePick}
            />
            <LayerManagePanel
              layers={loaded.layers.map((layer) => layer.config)}
              visible={visibleLayers}
              activeLayerId={activeLayerId}
              drawTool={drawTool}
              canEdit={canEditData}
              busy={dataBusy}
              onToggleVisible={(id) =>
                setVisibleLayers((prev) => ({ ...prev, [id]: prev[id] === false }))
              }
              onSelectLayer={(id) => {
                setActiveLayerId(id)
                setDrawTool(null)
              }}
              onDrawTool={setDrawTool}
              onAddLayer={handleAddLayer}
              onDeleteLayer={handleDeleteLayer}
            />
          </div>
        </div>

        {panelOpen && selectedLocId && (
          <div className="absolute inset-y-0 right-0 z-[1200] w-full shadow-xl md:static md:z-auto md:w-[24rem] md:shadow-none">
            <DetailPanel
              key={selectedLocId}
              locId={selectedLocId}
              record={records.get(selectedLocId)}
              onClose={() => setPanelOpen(false)}
              canEdit={canEditData}
              saving={dataBusy}
              onSave={(fields) => handleSaveMetadata(selectedLocId, fields)}
              onDelete={() => handleDeleteFeature(selectedLocId)}
            />
          </div>
        )}
      </div>
    </div>
  )
}
