import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet-draw'
import type { DrawTool } from '../lib/layer-data'
import type { BasemapId, CrsName, DatasetRecord, LoadedMap } from '../types'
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
import { tooltipHtml } from '../lib/meta'
import { resolveStyle, toPathOptions } from '../lib/style'
import { geoJsonFromLeafletLayer } from '../lib/map-geometry'
import { enableGeometryEditing, layerContainsRoot, syncEditingMarkers } from '../lib/map-layer-edit'
import { enableShapeTranslate } from '../lib/map-shape-move'
import {
  formatArea,
  formatDistance,
  pathLength,
  polygonArea,
  type MeasurePoint,
} from '../lib/measure'
import type { MeasureTool } from '../lib/measure-tool'
import type { WorkspaceFs } from '../lib/workspace-fs'

type MapCanvasProps = {
  fs: WorkspaceFs
  loaded: LoadedMap
  /** Projektion der aktiven Ebene (Leaflet-CRS). */
  viewCrs: CrsName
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
  measureTool?: MeasureTool
  measureClearKey?: number
  onDrawCreated?: (layer: L.Layer) => void
  onGeometryEdited?: (locId: string, geometry: GeoJSON.Geometry) => void
  onMeasureSummary?: (summary: string) => void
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
  try {
    const center = map.getCenter()
    const zoom = map.getZoom()
    map.invalidateSize({ pan: false })
    map.setView(center, zoom, { animate: false })
  } catch {
    // Karte ist noch nicht positioniert oder bereits entfernt.
  }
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
  measureTool = null,
  measureClearKey = 0,
  onDrawCreated,
  onGeometryEdited,
  onMeasureSummary,
  onLocalTilesAvailability,
  viewCrs,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const bundlesRef = useRef<Map<string, LayerBundle>>(new Map())
  const onSelectRef = useRef(onSelectLoc)
  const onDrawCreatedRef = useRef(onDrawCreated)
  const onGeometryEditedRef = useRef(onGeometryEdited)
  const onMeasureSummaryRef = useRef(onMeasureSummary)
  const measureToolRef = useRef(measureTool)
  measureToolRef.current = measureTool
  const recordsRef = useRef(records)
  recordsRef.current = records
  const geometrySaveTimerRef = useRef<number | null>(null)
  const focusLocIdRef = useRef(focusLocId)
  focusLocIdRef.current = focusLocId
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
    onMeasureSummaryRef.current = onMeasureSummary
  }, [onMeasureSummary])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const epoch = workspaceMapEpoch(fs.name, viewCrs)
    const crs = viewCrs === 'Simple' ? L.CRS.Simple : L.CRS.EPSG3857
    const useWebBasemap = useWebBasemapActive(basemap, viewCrs)
    const viewZoom = mapZoomLimitsForView({ ...loaded.config, crs: viewCrs }, useWebBasemap)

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
  }, [fs, viewCrs, loaded.config.center, loaded.config.initialZoom])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const useWebBasemap = useWebBasemapActive(basemap, viewCrs)
    const viewZoom = mapZoomLimitsForView({ ...loaded.config, crs: viewCrs }, useWebBasemap)
    map.setMinZoom(viewZoom.minZoom)
    map.setMaxZoom(viewZoom.maxZoom)
    const z = map.getZoom()
    if (z < viewZoom.minZoom) map.setZoom(viewZoom.minZoom)
    else if (z > viewZoom.maxZoom) map.setZoom(viewZoom.maxZoom)
  }, [mapReady, basemap, loaded.config, viewCrs])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    if (webBasemapLayerRef.current) {
      map.removeLayer(webBasemapLayerRef.current)
      webBasemapLayerRef.current = null
    }

    const useWebBasemap = useWebBasemapActive(basemap, viewCrs)
    if (!useWebBasemap) return

    const viewZoom = mapZoomLimitsForView({ ...loaded.config, crs: viewCrs }, true)
    const layer = addWebBasemapLayer(map, basemap, viewCrs, viewZoom.maxZoom)
    webBasemapLayerRef.current = layer

    return () => {
      if (webBasemapLayerRef.current) {
        map.removeLayer(webBasemapLayerRef.current)
        webBasemapLayerRef.current = null
      }
    }
  }, [mapReady, basemap, loaded.config, viewCrs])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const wantLocal = localTiles
    let cancelled = false
    let tileLayer: ReturnType<typeof createLocalTileLayer> | null = null

    void (async () => {
      const available = await hasLocalTileFiles(fs, loaded.config, loaded.config.tileFormat)
      if (cancelled || mapRef.current !== map) return
      onLocalTilesAvailability?.(available)
      if (!wantLocal || !available) return
      tileLayer = createLocalTileLayer({
        fs,
        config: loaded.config,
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
    loaded.config,
    loaded.config.tileFormat,
    loaded.config.minZoom,
    loaded.config.maxZoom,
    loaded.config.maxNativeZoom,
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
          leafletLayer.on('click', () => {
            if (measureToolRef.current) return
            onSelectRef.current(locId)
          })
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
    if (bounds.isValid() && !fittedRef.current && !focusLocIdRef.current) {
      const useWeb = useWebBasemapActive(basemap, viewCrs)
      const viewZoom = mapZoomLimitsForView({ ...loaded.config, crs: viewCrs }, useWeb)
      map.fitBounds(bounds, {
        padding: [36, 36],
        maxZoom: Math.max(viewZoom.maxZoom, loaded.config.initialZoom, 4),
      })
      fittedRef.current = true
      savedViewRef.current = savedViewFromMap(map)
    }
  }, [loaded.layers, visibleLayers, mapReady, basemap, loaded.config, viewCrs])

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
    const useWeb = useWebBasemapActive(basemap, viewCrs)
    const viewZoom = mapZoomLimitsForView({ ...loaded.config, crs: viewCrs }, useWeb)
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
  }, [focusLocId, basemap, loaded.config, mapReady, viewCrs])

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
    if (!map || !mapReady || !canEdit || drawTool || measureTool || !selectedLocId) return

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
    const disableMove = enableShapeTranslate(map, targetLayer, () => {
      syncEditingMarkers(targetLayer!)
      const geometry = geoJsonFromLeafletLayer(targetLayer!)
      if (geometry) onGeometryEditedRef.current?.(selectedLocId, geometry)
    })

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
      disableMove?.()
      disableEditing?.()
    }
  }, [canEdit, drawTool, measureTool, selectedLocId, mapReady, loaded.layers])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    if (!measureTool || drawTool) {
      onMeasureSummaryRef.current?.('')
      return
    }

    const group = L.layerGroup().addTo(map)
    const points: MeasurePoint[] = []
    let finished = false
    map.doubleClickZoom.disable()

    const redraw = () => {
      group.clearLayers()
      const latlngs = points.map((point) => L.latLng(point.lat, point.lng))
      for (const latlng of latlngs) {
        L.circleMarker(latlng, {
          radius: 4,
          color: '#9a3412',
          fillColor: '#fdba74',
          fillOpacity: 1,
          weight: 2,
        }).addTo(group)
      }
      if (measureTool === 'distance' && latlngs.length >= 2) {
        L.polyline(latlngs, { color: '#c2410c', weight: 3, dashArray: '6 4' }).addTo(group)
      }
      if (measureTool === 'area' && latlngs.length >= 2) {
        L.polygon(latlngs, {
          color: '#c2410c',
          weight: 2,
          fillColor: '#fb923c',
          fillOpacity: 0.2,
          dashArray: '6 4',
        }).addTo(group)
      }

      if (measureTool === 'distance') {
        const length = pathLength(points, viewCrs)
        onMeasureSummaryRef.current?.(
          points.length < 2 ? 'Mindestens zwei Punkte setzen.' : `Strecke: ${formatDistance(length, viewCrs)}`,
        )
      } else {
        const area = polygonArea(points, viewCrs)
        const perimeter = pathLength(
          points.length >= 3 ? [...points, points[0]!] : points,
          viewCrs,
        )
        onMeasureSummaryRef.current?.(
          points.length < 3
            ? 'Mindestens drei Punkte setzen.'
            : `Fläche: ${formatArea(area, viewCrs)} · Umfang: ${formatDistance(perimeter, viewCrs)}`,
        )
      }
    }

    const onClick = (event: L.LeafletMouseEvent) => {
      if (finished) return
      points.push({ lat: event.latlng.lat, lng: event.latlng.lng })
      redraw()
    }
    const onDblClick = (event: L.LeafletMouseEvent) => {
      L.DomEvent.stop(event.originalEvent)
      if (points.length > 0) points.pop()
      finished = true
      redraw()
    }

    map.on('click', onClick)
    map.on('dblclick', onDblClick)
    redraw()

    return () => {
      map.off('click', onClick)
      map.off('dblclick', onDblClick)
      map.doubleClickZoom.enable()
      map.removeLayer(group)
    }
  }, [measureTool, measureClearKey, drawTool, mapReady, viewCrs])

  return <div ref={containerRef} className="h-full w-full" />
}
