import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FileBox, PanelRightClose, PanelRightOpen } from 'lucide-react'
import { DetailPanel } from './components/DetailPanel'
import { BasemapControl } from './components/BasemapControl'
import { LayerManagePanel } from './components/LayerManagePanel'
import { MapCanvas } from './components/MapCanvas'
import { MeasureControl } from './components/MeasureControl'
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
  duplicatePolygonFeature,
  ensureEmptyLayerTable,
  newLayerConfig,
  removeFeatureFromLayers,
  replaceFeatureGeometry,
  updateFeatureGeometry,
  updateFeatureMetadata,
  writeMapConfigLayers,
  type DrawTool,
} from './lib/layer-data'
import { geoJsonFromLeafletLayer } from './lib/map-geometry'
import { basemapAfterCrsChange } from './lib/map-crs'
import { basemapIdsForCrs } from './lib/basemaps'
import { mapViewCrs } from './lib/layer-crs'
import { patchMapConfigBasemap } from './lib/save-map-config'
import { LayerCreateDialog } from './components/LayerCreateDialog'
import { GpkgFolderPromptDialog } from './components/GpkgFolderPromptDialog'
import { NewProjectDialog, type NewProjectOptions } from './components/NewProjectDialog'
import type { FlatMeta } from './types'
import L from 'leaflet'
import { loadMapWorkspace, reloadRecord } from './lib/load-map'
import { locIdsInLayer, neighborLocId, objectListIndex } from './lib/layer-objects'
import { isPolygonGeometry } from './lib/geometry-ops'
import { locIdFromProperties } from './lib/gpkg/fsmap-meta'
import type { MeasureTool } from './lib/measure-tool'
import { collectHits, filterHits } from './lib/search'
import type { BasemapId, CrsName, DatasetRecord, FeatureHit, LoadedMap } from './types'
import type { WorkspaceFs } from './lib/workspace-fs'
import { bootstrapNewGpkgProject } from './lib/gpkg-project'
import type { HostGpkgPayload } from './lib/host-embed'
import {
  createGpkgFileInDirectory,
  loadGpkgSession,
  loadSampleGpkgWorkspace,
  persistGpkgSession,
  pickGpkgFileHandle,
  pickNewProjectDirectory,
  pickParentDirectoryForGpkgFile,
  pickTilesDirectory,
  tryGetParentForGpkg,
  queryReadAccess,
  queryWriteAccess,
  supportsFilePicker,
  workspaceFromGpkgHandles,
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
  const [status, setStatus] = useState('Keine GeoPackage geöffnet')
  const [tilesLinked, setTilesLinked] = useState(false)
  const [waitingHost, setWaitingHost] = useState(embedMode)
  const [basemap, setBasemap] = useState<BasemapId>('osm')
  const [localTiles, setLocalTiles] = useState(false)
  const [savingBasemap, setSavingBasemap] = useState(false)
  const [localTilesAvailable, setLocalTilesAvailable] = useState<boolean | undefined>(undefined)
  const [configPath, setConfigPath] = useState<string | null>(null)
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null)
  const [drawTool, setDrawTool] = useState<DrawTool>(null)
  const [measureTool, setMeasureTool] = useState<MeasureTool>(null)
  const [measureSummary, setMeasureSummary] = useState('')
  const [measureClearKey, setMeasureClearKey] = useState(0)
  const [dataBusy, setDataBusy] = useState(false)
  const [writeAccess, setWriteAccess] = useState(false)
  const [layerDialogOpen, setLayerDialogOpen] = useState(false)
  const [newProjectOpen, setNewProjectOpen] = useState(false)
  const [folderPrompt, setFolderPrompt] = useState<{
    kind: 'open'
    gpkg: FileSystemFileHandle
  } | null>(null)

  const hits = useMemo(
    () => (loaded ? collectHits(loaded.layers, records) : []),
    [loaded, records],
  )
  const filtered = useMemo(() => filterHits(hits, query), [hits, query])

  const activeLayerBundle = useMemo(() => {
    if (!loaded || !activeLayerId) return null
    return loaded.layers.find((layer) => layer.config.id === activeLayerId) ?? null
  }, [loaded, activeLayerId])

  const activeLayerLocIds = useMemo(
    () => (activeLayerBundle ? locIdsInLayer(activeLayerBundle) : []),
    [activeLayerBundle],
  )

  const selectedObjectIndex = useMemo(
    () => objectListIndex(activeLayerLocIds, selectedLocId),
    [activeLayerLocIds, selectedLocId],
  )

  const selectedIsPolygon = useMemo(() => {
    if (!loaded || !selectedLocId) return false
    for (const layer of loaded.layers) {
      const feature = layer.geojson.features.find(
        (item) => locIdFromProperties(item.properties) === selectedLocId,
      )
      if (feature) return isPolygonGeometry(feature.geometry)
    }
    return false
  }, [loaded, selectedLocId])

  const applyLoaded = useCallback(
    async (
      nextFs: WorkspaceFs,
      next: LoadedMap,
      locId?: string | null,
      options?: { preserveDrawTool?: boolean },
    ) => {
    setFs(nextFs)
    if (nextFs.kind === 'gpkg' && nextFs.gpkgHandle && nextFs.rootHandle) {
      const gpkgOk = await queryWriteAccess(nextFs.gpkgHandle)
      const parentOk = await queryWriteAccess(nextFs.rootHandle)
      setWriteAccess(gpkgOk && parentOk)
    } else {
      setWriteAccess(false)
    }
    setTilesLinked(Boolean(nextFs.tilesRootHandle))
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
    if (!options?.preserveDrawTool) setDrawTool(null)
    setStatus(`${nextFs.gpkgName} · ${next.layers.length} Ebenen · ${next.records.size} Objekte`)
    setError(next.warnings[0] ?? null)
    if (locId) {
      setSelectedLocId(locId)
      setFocusLocId(locId)
      setPanelOpen(true)
    }
  },
  [],
  )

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
  const geometryWriteRef = useRef(Promise.resolve())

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

  const attachFromHost = useCallback(async (payload: HostGpkgPayload, locId?: string | null) => {
    const nextFs = workspaceFromGpkgHandles({
      gpkg: payload.gpkgHandle,
      parent: payload.parentHandle,
      tiles: payload.tilesHandle ?? null,
    })
    await persistGpkgSession({
      gpkg: payload.gpkgHandle,
      parent: payload.parentHandle,
      tiles: payload.tilesHandle,
    })
    await openWorkspaceRef.current(nextFs, locId ?? payload.locId ?? embedBoot?.locId)
  }, [])

  useEffect(() => {
    if (!embedBoot) {
      void (async () => {
        const restored = await loadGpkgSession()
        if (!restored) return
        if (!(await queryReadAccess(restored.gpkg))) return
        const nextFs = workspaceFromGpkgHandles(restored)
        await openWorkspaceRef.current(nextFs)
      })()
      return
    }

    notifyHostReady(embedBoot.parentOrigin)
    return attachHostListener(embedBoot.parentOrigin, {
      onGpkg: (payload) => {
        void attachFromHost(payload)
      },
      onMutated: (locId, reason) => {
        if (reason === 'basemap' || reason === 'projection') return
        void refreshLocRef.current(locId)
      },
      onOpenLoc: (locId) => {
        selectLoc(locId, { focus: true })
      },
    })
  }, [attachFromHost])

  const openPickedGpkg = async (
    picked: { gpkg: FileSystemFileHandle; parent: FileSystemDirectoryHandle },
    tiles?: FileSystemDirectoryHandle | null,
  ) => {
    const withPerm = picked.gpkg as FileSystemFileHandle & {
      requestPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>
    }
    if (withPerm.requestPermission) {
      await withPerm.requestPermission({ mode: 'readwrite' })
    }
    const nextFs = workspaceFromGpkgHandles({ ...picked, tiles: tiles ?? null })
    await persistGpkgSession({ ...picked, tiles })
    await openWorkspace(nextFs)
  }

  const finishNewGpkgProject = async (
    gpkg: FileSystemFileHandle,
    parent: FileSystemDirectoryHandle,
    options: NewProjectOptions,
  ) => {
    const nextFs = workspaceFromGpkgHandles({ gpkg, parent, tiles: null })
    await bootstrapNewGpkgProject(nextFs, {
      title: options.title,
      crs: options.crs,
      basemap: options.crs === 'Simple' ? 'none' : 'osm',
      localTiles: options.localTiles,
    })
    await openPickedGpkg({ gpkg, parent })
  }

  const openGpkgWithParentResolution = async (gpkg: FileSystemFileHandle) => {
    const parent = await tryGetParentForGpkg(gpkg)
    if (!parent) {
      setFolderPrompt({ kind: 'open', gpkg })
      return
    }
    await openPickedGpkg({ gpkg, parent })
  }

  const handlePickOpen = async () => {
    setBusy(true)
    setError(null)
    try {
      const gpkg = await pickGpkgFileHandle()
      if (!gpkg) return
      await openGpkgWithParentResolution(gpkg)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleSubmitNewProject = async (options: NewProjectOptions) => {
    setNewProjectOpen(false)
    setBusy(true)
    setError(null)
    try {
      const baseName =
        options.title
          .trim()
          .replace(/[^\p{L}\p{N}._-]+/gu, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 48) || 'lageplan'
      const parent = await pickNewProjectDirectory()
      if (!parent) return
      const gpkg = await createGpkgFileInDirectory(parent, `${baseName}.gpkg`)
      await finishNewGpkgProject(gpkg, parent, options)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleFolderPromptPick = async () => {
    if (!folderPrompt) return
    setBusy(true)
    setError(null)
    try {
      const parent = await pickParentDirectoryForGpkgFile(folderPrompt.gpkg)
      const pending = folderPrompt
      setFolderPrompt(null)
      await openPickedGpkg({ gpkg: pending.gpkg, parent })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleLinkTiles = async () => {
    if (!fs || fs.kind !== 'gpkg' || !fs.gpkgHandle || !fs.rootHandle) return
    try {
      const tiles = await pickTilesDirectory()
      if (!tiles) return
      const nextFs = workspaceFromGpkgHandles({
        gpkg: fs.gpkgHandle,
        parent: fs.rootHandle,
        tiles,
      })
      await persistGpkgSession({ gpkg: fs.gpkgHandle, parent: fs.rootHandle, tiles })
      if (loaded) {
        await openWorkspace(nextFs)
      } else {
        setFs(nextFs)
        setTilesLinked(true)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const handleSample = async () => {
    try {
      const sample = await loadSampleGpkgWorkspace()
      await openWorkspace(sample)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const selectLoc = (locId: string, options?: { focus?: boolean }) => {
    setDrawTool(null)
    setMeasureTool(null)
    setSelectedLocId(locId)
    setFocusLocId(options?.focus ? locId : null)
    setPanelOpen(true)
    if (embedBoot) notifyHostOpenLoc(embedBoot.parentOrigin, locId)
  }

  const pickHit = (hit: FeatureHit) => {
    setQuery('')
    selectLoc(hit.locId, { focus: true })
  }

  const stepObjectInLayer = useCallback(
    (delta: -1 | 1) => {
      const next = neighborLocId(activeLayerLocIds, selectedLocId, delta)
      if (next) selectLoc(next, { focus: true })
    },
    [activeLayerLocIds, selectedLocId],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!loaded || activeLayerLocIds.length === 0) return
      if (!event.altKey) return
      const target = event.target
      if (target instanceof HTMLElement) {
        const tag = target.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        stepObjectInLayer(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        stepObjectInLayer(1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeLayerLocIds.length, loaded, stepObjectInLayer])

  const canPersistBasemap = Boolean(
    fs && fs.kind === 'gpkg' && fs.writeText && writeAccess && configPath && loaded,
  )
  const canEditData = canPersistBasemap

  const reloadWorkspace = useCallback(
    async (options?: { preserveDrawTool?: boolean }) => {
      if (!fs) return
      const next = await loadMapWorkspace(fs)
      await applyLoaded(fs, next, undefined, options)
    },
    [fs, applyLoaded],
  )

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

  const submitNewLayer = (value: { label: string; idPrefix?: string; crs: CrsName }) => {
    if (!fs || !loaded || !configPath) return
    void (async () => {
      setDataBusy(true)
      try {
        const configs = loaded.layers.map((l) => l.config)
        const created = newLayerConfig(configs, loaded.config.crs, {
          label: value.label,
          idPrefix: value.idPrefix,
          crs: value.crs,
        })
        const nextConfigs = [...configs, created]
        await writeMapConfigLayers(fs, configPath, nextConfigs)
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
        `Ebene „${layer.config.label}“ aus der Sidecar-Konfiguration entfernen?\n\nDie Tabelle bleibt in der GeoPackage erhalten.`,
      )
    ) {
      return
    }
    void (async () => {
      setDataBusy(true)
      try {
        const nextConfigs = loaded.layers.map((l) => l.config).filter((l) => l.id !== layerId)
        await writeMapConfigLayers(fs, configPath, nextConfigs)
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
      const current = loaded.layers
        .flatMap((layer) => layer.geojson.features)
        .find((feature) => locIdFromProperties(feature.properties) === locId)
      if (current && JSON.stringify(current.geometry) === JSON.stringify(geometry)) return

      setLoaded((prev) =>
        prev ? { ...prev, layers: replaceFeatureGeometry(prev.layers, locId, geometry) } : prev,
      )

      const config = loaded.config
      geometryWriteRef.current = geometryWriteRef.current
        .catch(() => undefined)
        .then(async () => {
          await updateFeatureGeometry(fs, config, locId, geometry)
          if (embedBoot) notifyHostMutated(embedBoot.parentOrigin, locId)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : String(err))
        })
    },
    [canEditData, embedBoot, fs, loaded],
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
        await reloadWorkspace({ preserveDrawTool: true })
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

  const handleDuplicateFeature = (locId: string) => {
    if (!canEditData || !fs || !loaded) return
    void (async () => {
      setDataBusy(true)
      try {
        const locIds = [...records.keys(), ...loaded.layers.flatMap((layer) =>
          layer.geojson.features
            .map((feature) => locIdFromProperties(feature.properties)?.trim())
            .filter(Boolean),
        )] as string[]
        const created = await duplicatePolygonFeature(fs, loaded.config, locId, locIds)
        if (embedBoot) notifyHostMutated(embedBoot.parentOrigin, created.locId)
        await reloadWorkspace()
        setActiveLayerId(created.layerId)
        setSelectedLocId(created.locId)
        setFocusLocId(created.locId)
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

  const viewCrs = useMemo(
    () => (loaded ? mapViewCrs(loaded, activeLayerId) : ('EPSG3857' as CrsName)),
    [loaded, activeLayerId],
  )

  useEffect(() => {
    if (!loaded) return
    const allowed = basemapIdsForCrs(viewCrs)
    if (allowed.includes(basemap)) return
    const next = basemapAfterCrsChange(viewCrs, basemap, localTiles)
    setBasemap(next.basemap)
    setLocalTiles(next.localTiles)
  }, [viewCrs, loaded, basemap, localTiles])

  const applyViewBackground = (next: { basemap: BasemapId; localTiles: boolean }) => {
    setBasemap(next.basemap)
    setLocalTiles(next.localTiles)
    setLoaded((prev) =>
      prev
        ? {
            ...prev,
            config: {
              ...prev.config,
              basemap: next.basemap,
              localTiles: next.localTiles,
            },
          }
        : prev,
    )
  }

  const handleBasemapChange = (next: { basemap: BasemapId; localTiles: boolean }) => {
    if (!loaded) return
    applyViewBackground(next)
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

  if (!loaded || !fs) {
    if (embedMode) {
      return (
        <div className="flex h-full items-center justify-center bg-[#e8efe8] p-6 text-sm text-zinc-700">
          {error
            ? error
            : waitingHost
              ? 'Warte auf GeoPackage vom Host…'
              : 'Karte wird geladen…'}
        </div>
      )
    }
    return (
      <>
        <NewProjectDialog
          open={newProjectOpen}
          busy={busy}
          onCancel={() => setNewProjectOpen(false)}
          onSubmit={(options) => void handleSubmitNewProject(options)}
        />
        <GpkgFolderPromptDialog
          open={folderPrompt !== null}
          gpkgFileName={folderPrompt?.gpkg.name ?? ''}
          busy={busy}
          onCancel={() => setFolderPrompt(null)}
          onPickFolder={() => void handleFolderPromptPick()}
        />
        <Welcome
          canPick={supportsFilePicker()}
          busy={busy}
          error={error}
          onOpen={() => void handlePickOpen()}
          onCreate={() => setNewProjectOpen(true)}
          onSample={() => void handleSample()}
        />
      </>
    )
  }

  return (
    <>
      <GpkgFolderPromptDialog
        open={folderPrompt !== null}
        gpkgFileName={folderPrompt?.gpkg.name ?? ''}
        busy={busy}
        onCancel={() => setFolderPrompt(null)}
        onPickFolder={() => void handleFolderPromptPick()}
      />
    <div className="flex h-full min-h-0 flex-col bg-zinc-100">
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-zinc-200 bg-white px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-zinc-900">{loaded.config.title}</p>
          <p className="truncate text-[11px] text-zinc-500">{status}</p>
        </div>
        {!embedMode && (
          <button
            type="button"
            onClick={() => void handlePickOpen()}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
          >
            <FileBox className="h-3.5 w-3.5" />
            GeoPackage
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
      {!writeAccess && fs?.kind === 'gpkg' && (
        <p className="shrink-0 border-b border-sky-200 bg-sky-50 px-3 py-1.5 text-xs text-sky-900">
          Nur Lesezugriff — zum Speichern die GeoPackage-Datei mit Schreibrechten erneut öffnen.
        </p>
      )}
      <LayerCreateDialog
        open={layerDialogOpen}
        busy={dataBusy}
        projectDefaultCrs={loaded.config.crs}
        onCancel={() => setLayerDialogOpen(false)}
        onSubmit={submitNewLayer}
      />

      <div className="relative flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <MapCanvas
            fs={fs}
            loaded={loaded}
            viewCrs={viewCrs}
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
            measureTool={measureTool}
            measureClearKey={measureClearKey}
            onDrawCreated={handleDrawCreated}
            onGeometryEdited={handleGeometryEdited}
            onMeasureSummary={setMeasureSummary}
            onLocalTilesAvailability={setLocalTilesAvailable}
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex flex-col gap-2 p-3 md:flex-row md:items-start md:justify-end md:flex-wrap">
            <div className="flex w-full min-w-[14rem] flex-col gap-2 md:mr-auto md:max-w-md md:flex-1">
              <SearchBox query={query} hits={filtered} onQuery={setQuery} onPick={pickHit} />
            </div>
            <MeasureControl
              tool={measureTool}
              summary={measureSummary}
              onTool={(tool) => {
                setMeasureTool(tool)
                setDrawTool(null)
                if (!tool) setMeasureSummary('')
              }}
              onClear={() => {
                setMeasureSummary('')
                setMeasureClearKey((value) => value + 1)
              }}
            />
            <BasemapControl
              viewCrs={viewCrs}
              basemap={basemap}
              localTiles={localTiles}
              canPersist={canPersistBasemap}
              saving={savingBasemap}
              localTilesAvailable={localTilesAvailable}
              tilesLinked={tilesLinked}
              onChange={handleBasemapChange}
              onLinkTiles={!embedMode ? () => void handleLinkTiles() : undefined}
            />
            <LayerManagePanel
              projectDefaultCrs={loaded.config.crs}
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
                setMeasureTool(null)
              }}
              onDrawTool={(tool) => {
                setDrawTool(tool)
                if (tool) setMeasureTool(null)
              }}
              onAddLayer={handleAddLayer}
              onDeleteLayer={handleDeleteLayer}
              activeLayerLabel={activeLayerBundle?.config.label}
              activeLayerLocIds={activeLayerLocIds}
              records={records}
              selectedLocId={selectedLocId}
              onSelectObject={(locId) => selectLoc(locId, { focus: true })}
              onStepObject={stepObjectInLayer}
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
              onDuplicate={
                selectedIsPolygon ? () => handleDuplicateFeature(selectedLocId) : undefined
              }
              onDelete={() => handleDeleteFeature(selectedLocId)}
              objectIndex={selectedObjectIndex}
              objectCount={activeLayerLocIds.length}
              onStepObject={stepObjectInLayer}
            />
          </div>
        )}
      </div>
    </div>
    </>
  )
}
