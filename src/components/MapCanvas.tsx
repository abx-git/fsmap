import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet-draw'
import type { DrawTool } from '../lib/layer-data'
import type { BasemapId, DatasetRecord, LoadedMap } from '../types'
import { basemapDefinition } from '../lib/basemaps'
import { addWebBasemapLayer } from '../lib/web-basemap-layer'
import { createLocalTileLayer } from '../lib/local-tile-layer'
import { hasLocalTileFiles } from '../lib/local-tiles-detect'
import { mapZoomLimitsForView } from '../lib/map-view-zoom'
import {
  applySavedMapView,
  savedViewFromMap,
  workspaceMapEpoch,
  type SavedMapView,
} from '../lib/map-view-persist'
import { createPlanImageOverlay } from '../lib/plan-image-layer'
import { tooltipHtml } from '../lib/meta'
import { resolveStyle, toPathOptions } from '../lib/style'
import { geoJsonFromLeafletLayer } from '../lib/map-geometry'
import { enableGeometryEditing, layerContainsRoot } from '../lib/map-layer-edit'
import type { WorkspaceFs } from '../lib/workspace-fs'

type MapCanvasProps = {
  fs: WorkspaceFs
  loaded: LoadedMap
  basemap: BasemapId
  localTiles: boolean
  visibleLayers: Record<string, boolean>
  records: Map<string, DatasetRecord>
  selectedLocId: string | null
  focusLocId: string | null
  panelOpen: boolean
  onSelectLoc: (locId: string) => void
  canEdit?: boolean
  activeLayerId?: string | null
  drawTool?: DrawTool
  onDrawCreated?: (layer: L.Layer) => void
  onGeometryEdited?: (locId: string, geometry: GeoJSON.Geometry) => void
  onLocalTilesAvailability?: (available: boolean) => void
}

type LayerBundle = {
  group: L.LayerGroup
  features: Map<string, L.Layer>
}

function useWebBasemapActive(basemap: BasemapId, crs: LoadedMap['config']['crs']): boolean {
  const def = basemapDefinition(basemap)
  return Boolean(def?.url && def.crs.includes(crs))
}

function keepView(map: L.Map): void {
  const center = map.getCenter()
  const zoom = map.getZoom()
  map.invalidateSize({ pan: false })
  map.setView(center, zoom, { animate: false })
}

function layerBounds(layer: L.Layer): L.LatLngBounds | null {
  if (layer instanceof L.CircleMarker) {
    return layer.getLatLng().toBounds(8)
  }
  if (layer instanceof L.Polygon || layer instanceof L.Polyline) {
    return layer.getBounds()
  }
  if (layer instanceof L.LayerGroup) {
    const bounds = L.latLngBounds([])
    let valid = false
    layer.eachLayer((child) => {
      const childBounds = layerBounds(child)
      if (childBounds?.isValid()) {
        bounds.extend(childBounds)
        valid = true
      }
    })
    return valid ? bounds : null
  }
  return null
}

function featureLatLng(layer: L.Layer): L.LatLng | null {
  if (layer instanceof L.CircleMarker) return layer.getLatLng()
  if (layer instanceof L.Polygon || layer instanceof L.Polyline) {
    return layer.getBounds().getCenter()
  }
  return null
}

function addLocLabel(group: L.LayerGroup, layer: L.Layer, locId: string): void {
  const latlng = featureLatLng(layer)
  if (!latlng) return
  L.marker(latlng, {
    interactive: false,
    keyboard: false,
    icon: L.divIcon({
      className: 'fsmap-label',
      html: `<span>${locId}</span>`,
      iconSize: [78, 16],
      iconAnchor: [39, 8],
    }),
  }).addTo(group)
}

export function MapCanvas({
  fs,
  loaded,
  basemap,
  localTiles,
  visibleLayers,
  records,
  selectedLocId,
  focusLocId,
  panelOpen,
  onSelectLoc,
  canEdit = false,
  activeLayerId = null,
  drawTool = null,
  onDrawCreated,
  onGeometryEdited,
  onLocalTilesAvailability,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const bundlesRef = useRef<Map<string, LayerBundle>>(new Map())
  const onSelectRef = useRef(onSelectLoc)
  const onDrawCreatedRef = useRef(onDrawCreated)
  const onGeometryEditedRef = useRef(onGeometryEdited)
  const recordsRef = useRef(records)
  recordsRef.current = records
  const geometrySaveTimerRef = useRef<number | null>(null)
  const fittedRef = useRef(false)
  const savedViewRef = useRef<SavedMapView | null>(null)
  const mapEpochRef = useRef<string | null>(null)
  const webBasemapLayerRef = useRef<L.TileLayer | null>(null)
  const [mapReady, setMapReady] = useState(false)
  useEffect(() => {
    onSelectRef.current = onSelectLoc
  }, [onSelectLoc])
  useEffect(() => {
    onDrawCreatedRef.current = onDrawCreated
  }, [onDrawCreated])
  useEffect(() => {
    onGeometryEditedRef.current = onGeometryEdited
  }, [onGeometryEdited])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const epoch = workspaceMapEpoch(fs.name, loaded.config.crs)
    const crs = loaded.config.crs === 'Simple' ? L.CRS.Simple : L.CRS.EPSG3857
    const useWebBasemap = useWebBasemapActive(basemap, loaded.config.crs)
    const viewZoom = mapZoomLimitsForView(loaded.config, useWebBasemap)

    const map = L.map(container, {
      crs,
      minZoom: viewZoom.minZoom,
      maxZoom: viewZoom.maxZoom,
      zoomControl: false,
      attributionControl: true,
    })
    L.control.zoom({ position: 'bottomleft' }).addTo(map)

    const restore =
      savedViewRef.current && mapEpochRef.current === epoch ? savedViewRef.current : null
    if (restore) {
      applySavedMapView(map, restore)
    } else {
      map.setView(loaded.config.center, loaded.config.initialZoom, { animate: false })
      fittedRef.current = false
    }
    mapEpochRef.current = epoch

    const persistView = () => {
      savedViewRef.current = savedViewFromMap(map)
    }
    map.on('moveend', persistView)
    map.on('zoomend', persistView)
    persistView()

    mapRef.current = map
    bundlesRef.current = new Map()
    setMapReady(true)

    const resize = () => keepView(map)
    const observer = new ResizeObserver(resize)
    observer.observe(container)
    window.setTimeout(resize, 0)

    return () => {
      observer.disconnect()
      map.off('moveend', persistView)
      map.off('zoomend', persistView)
      savedViewRef.current = savedViewFromMap(map)
      map.remove()
      mapRef.current = null
      webBasemapLayerRef.current = null
      bundlesRef.current = new Map()
      setMapReady(false)
    }
  }, [fs, loaded.config.crs])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const useWebBasemap = useWebBasemapActive(basemap, loaded.config.crs)
    const viewZoom = mapZoomLimitsForView(loaded.config, useWebBasemap)
    map.setMinZoom(viewZoom.minZoom)
    map.setMaxZoom(viewZoom.maxZoom)
    const z = map.getZoom()
    if (z < viewZoom.minZoom) map.setZoom(viewZoom.minZoom)
    else if (z > viewZoom.maxZoom) map.setZoom(viewZoom.maxZoom)
  }, [mapReady, basemap, loaded.config, loaded.config.crs])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    if (webBasemapLayerRef.current) {
      map.removeLayer(webBasemapLayerRef.current)
      webBasemapLayerRef.current = null
    }

    const useWebBasemap = useWebBasemapActive(basemap, loaded.config.crs)
    if (!useWebBasemap) return

    const viewZoom = mapZoomLimitsForView(loaded.config, true)
    const layer = addWebBasemapLayer(map, basemap, loaded.config.crs, viewZoom.maxZoom)
    webBasemapLayerRef.current = layer

    return () => {
      if (webBasemapLayerRef.current) {
        map.removeLayer(webBasemapLayerRef.current)
        webBasemapLayerRef.current = null
      }
    }
  }, [mapReady, basemap, loaded.config, loaded.config.crs])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const wantLocal = localTiles || basemap === 'localTiles'
    let cancelled = false
    let tileLayer: ReturnType<typeof createLocalTileLayer> | null = null

    void (async () => {
      const available = await hasLocalTileFiles(
        fs,
        loaded.config.mapDir,
        loaded.config.tileFormat,
      )
      if (cancelled || mapRef.current !== map) return
      onLocalTilesAvailability?.(available)
      if (!wantLocal || !available) return
      tileLayer = createLocalTileLayer({
        fs,
        mapDir: loaded.config.mapDir,
        tileFormat: loaded.config.tileFormat,
        minZoom: loaded.config.minZoom,
        maxZoom: loaded.config.maxZoom,
        maxNativeZoom: loaded.config.maxNativeZoom,
        tileSize: 256,
      })
      tileLayer.addTo(map)
    })()

    return () => {
      cancelled = true
      if (tileLayer) map.removeLayer(tileLayer)
    }
  }, [
    fs,
    mapReady,
    basemap,
    localTiles,
    onLocalTilesAvailability,
    loaded.config.mapDir,
    loaded.config.tileFormat,
    loaded.config.minZoom,
    loaded.config.maxZoom,
    loaded.config.maxNativeZoom,
  ])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    if (loaded.config.crs !== 'Simple' || basemap !== 'planImage') return
    const spec = loaded.config.planImage
    if (!spec?.file.trim()) return

    let cancelled = false
    let overlayRevoke: (() => void) | null = null
  let overlayLayer: L.ImageOverlay | null = null

    void (async () => {
      try {
        const result = await createPlanImageOverlay(fs, loaded.config.mapDir, spec)
        if (cancelled || !result || mapRef.current !== map) {
          result?.revoke()
          return
        }
        result.layer.addTo(map)
        overlayLayer = result.layer
        overlayRevoke = result.revoke
        if (!fittedRef.current && !focusLocId) {
          map.fitBounds(result.layer.getBounds(), { padding: [28, 28] })
          fittedRef.current = true
        }
      } catch {
        /* fehlende Datei — Hinweis im Basemap-Panel */
      }
    })()

    return () => {
      cancelled = true
      if (overlayLayer) map.removeLayer(overlayLayer)
      overlayRevoke?.()
    }
  }, [
    fs,
    mapReady,
    basemap,
    focusLocId,
    loaded.config.crs,
    loaded.config.mapDir,
    loaded.config.planImage,
  ])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    for (const bundle of bundlesRef.current.values()) {
      map.removeLayer(bundle.group)
    }
    const bundles = new Map<string, LayerBundle>()

    for (const layer of loaded.layers) {
      const group = L.layerGroup()
      const features = new Map<string, L.Layer>()
      const geo = L.geoJSON(layer.geojson, {
        pointToLayer: (feature, latlng) => {
          const locId =
            feature.properties && typeof feature.properties.locId === 'string'
              ? feature.properties.locId
              : ''
          const record = locId ? recordsRef.current.get(locId) : undefined
          const style = resolveStyle(layer.config, feature, record)
          return L.circleMarker(latlng, {
            ...toPathOptions(style),
            radius: style.radius ?? 8,
          })
        },
        style: (feature) => {
          if (!feature) return {}
          const locId =
            feature.properties && typeof feature.properties.locId === 'string'
              ? feature.properties.locId
              : ''
          const record = locId ? recordsRef.current.get(locId) : undefined
          return toPathOptions(resolveStyle(layer.config, feature, record))
        },
        onEachFeature: (feature, leafletLayer) => {
          const locId =
            feature.properties && typeof feature.properties.locId === 'string'
              ? feature.properties.locId.trim()
              : ''
          if (!locId) return
          features.set(locId, leafletLayer)
          const record = recordsRef.current.get(locId)
          leafletLayer.bindTooltip(tooltipHtml(record, locId, layer.config.label), {
            sticky: true,
            direction: 'top',
            opacity: 0.95,
          })
          leafletLayer.on('click', () => onSelectRef.current(locId))
          addLocLabel(group, leafletLayer, locId)
        },
      })
      geo.addTo(group)
      if (visibleLayers[layer.config.id] !== false) group.addTo(map)
      bundles.set(layer.config.id, { group, features })
    }

    bundlesRef.current = bundles

    const bounds = L.latLngBounds([])
    for (const layer of loaded.layers) {
      const geo = L.geoJSON(layer.geojson)
      const layerBounds = geo.getBounds()
      if (layerBounds.isValid()) bounds.extend(layerBounds)
    }
    if (bounds.isValid() && !fittedRef.current && !focusLocId) {
      const useWeb = useWebBasemapActive(basemap, loaded.config.crs)
      const viewZoom = mapZoomLimitsForView(loaded.config, useWeb)
      map.fitBounds(bounds, {
        padding: [36, 36],
        maxZoom: Math.max(viewZoom.maxZoom, loaded.config.initialZoom, 4),
      })
      fittedRef.current = true
      savedViewRef.current = savedViewFromMap(map)
    }
  }, [loaded.layers, visibleLayers, mapReady, focusLocId, basemap, loaded.config])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    for (const layer of loaded.layers) {
      const bundle = bundlesRef.current.get(layer.config.id)
      if (!bundle) continue
      const visible = visibleLayers[layer.config.id] !== false
      if (visible && !map.hasLayer(bundle.group)) bundle.group.addTo(map)
      if (!visible && map.hasLayer(bundle.group)) map.removeLayer(bundle.group)

      for (const [locId, leafletLayer] of bundle.features) {
        const feature = layer.geojson.features.find(
          (item) => item.properties && item.properties.locId === locId,
        )
        if (!feature) continue
        const record = records.get(locId)
        const style = resolveStyle(layer.config, feature, record)
        const applyStyleToPath = (path: L.Path) => {
          path.setStyle(toPathOptions(style))
          if (path instanceof L.CircleMarker) {
            path.setRadius(style.radius ?? 8)
          }
          path.setStyle({
            weight: locId === selectedLocId ? 4 : (style.weight ?? 2),
          })
        }
        if (leafletLayer instanceof L.LayerGroup) {
          leafletLayer.eachLayer((child) => {
            if (child instanceof L.Path) applyStyleToPath(child)
          })
        } else if (leafletLayer instanceof L.Path) {
          applyStyleToPath(leafletLayer)
        }
        leafletLayer.setTooltipContent(tooltipHtml(record, locId, layer.config.label))
      }
    }
  }, [loaded.layers, records, selectedLocId, visibleLayers, mapReady])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const timer = window.setTimeout(() => keepView(map), 50)
    return () => window.clearTimeout(timer)
  }, [panelOpen, mapReady])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !focusLocId) return
    const useWeb = useWebBasemapActive(basemap, loaded.config.crs)
    const viewZoom = mapZoomLimitsForView(loaded.config, useWeb)
    const currentZoom = map.getZoom()

    for (const bundle of bundlesRef.current.values()) {
      const layer = bundle.features.get(focusLocId)
      if (!layer) continue

      const bounds = layerBounds(layer)

      if (layer instanceof L.CircleMarker) {
        const latlng = layer.getLatLng()
        if (!map.getBounds().contains(latlng)) {
          map.setView(latlng, Math.max(currentZoom, viewZoom.minZoom, 4), { animate: false })
        }
      } else if (bounds?.isValid()) {
        if (map.getBounds().contains(bounds)) break
        map.fitBounds(bounds, {
          padding: [48, 48],
          maxZoom: Math.max(currentZoom, viewZoom.maxZoom),
          animate: false,
        })
      }
      break
    }
  }, [focusLocId, basemap, loaded.config, mapReady])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !canEdit || !drawTool || !activeLayerId) return

    const drawMap = map as L.DrawMap
    const guide = new L.FeatureGroup().addTo(map)
    let activeDraw: L.Draw.Feature | undefined

    const shapeOptions = { color: '#0f766e', weight: 2, fillOpacity: 0.25 }

    if (drawTool === 'point') {
      activeDraw = new L.Draw.Marker(drawMap, {
        icon: L.divIcon({ className: 'fsmap-draw-point', iconSize: [12, 12] }),
      })
    } else if (drawTool === 'line') {
      activeDraw = new L.Draw.Polyline(drawMap, { shapeOptions })
    } else if (drawTool === 'polygon') {
      activeDraw = new L.Draw.Polygon(drawMap, { shapeOptions, allowIntersection: false })
    }

    const onCreated = (event: L.LeafletEvent) => {
      const created = event as L.DrawEvents.Created
      guide.addLayer(created.layer)
      onDrawCreatedRef.current?.(created.layer)
      activeDraw?.enable()
    }

    map.on(L.Draw.Event.CREATED, onCreated)
    activeDraw?.enable()

    return () => {
      map.off(L.Draw.Event.CREATED, onCreated)
      activeDraw?.disable()
      map.removeLayer(guide)
    }
  }, [canEdit, drawTool, activeLayerId, mapReady])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !canEdit || drawTool || !selectedLocId) return

    let targetLayer: L.Layer | null = null
    for (const bundle of bundlesRef.current.values()) {
      const layer = bundle.features.get(selectedLocId)
      if (layer) {
        targetLayer = layer
        break
      }
    }
    if (!targetLayer) return

    const disableEditing = enableGeometryEditing(targetLayer)
    if (!disableEditing) return

    const queueSave = () => {
      if (geometrySaveTimerRef.current) window.clearTimeout(geometrySaveTimerRef.current)
      geometrySaveTimerRef.current = window.setTimeout(() => {
        geometrySaveTimerRef.current = null
        const geometry = geoJsonFromLeafletLayer(targetLayer!)
        if (geometry) onGeometryEditedRef.current?.(selectedLocId, geometry)
      }, 450)
    }

    const onEditMove = (event: L.LeafletEvent) => {
      const layer = (event as L.DrawEvents.EditMove).layer
      if (layerContainsRoot(targetLayer, layer)) queueSave()
    }
    const onEditVertex = (event: L.LeafletEvent) => {
      const poly = (event as L.DrawEvents.EditVertex).poly
      if (layerContainsRoot(targetLayer, poly)) queueSave()
    }

    map.on(L.Draw.Event.EDITMOVE, onEditMove)
    map.on(L.Draw.Event.EDITVERTEX, onEditVertex)

    return () => {
      map.off(L.Draw.Event.EDITMOVE, onEditMove)
      map.off(L.Draw.Event.EDITVERTEX, onEditVertex)
      if (geometrySaveTimerRef.current) {
        window.clearTimeout(geometrySaveTimerRef.current)
        geometrySaveTimerRef.current = null
      }
      disableEditing()
    }
  }, [canEdit, drawTool, selectedLocId, mapReady, loaded.layers])

  return <div ref={containerRef} className="h-full w-full" />
}
