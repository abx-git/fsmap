import L from 'leaflet'
import type { PlanImageConfig } from '../types'
import type { WorkspaceFs } from './workspace-fs'
import { mapJoin } from './load-map'

export type PlanImageOverlayHandle = {
  layer: L.ImageOverlay
  revoke: () => void
}

function loadImageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => reject(new Error('Plan-Bild konnte nicht geladen werden.'))
    img.src = url
  })
}

function boundsExpression(
  spec: PlanImageConfig,
  width: number,
  height: number,
): L.LatLngBoundsExpression {
  if (spec.bounds) return spec.bounds
  return [
    [0, 0],
    [height, width],
  ]
}

export async function createPlanImageOverlay(
  fs: WorkspaceFs,
  mapDir: string,
  spec: PlanImageConfig,
): Promise<PlanImageOverlayHandle | null> {
  const rel = spec.file.replace(/^\/+/, '').trim()
  if (!rel) return null
  const path = mapJoin(mapDir, rel)
  const blob = await fs.readBlob(path)
  if (!blob) return null
  const url = URL.createObjectURL(blob)
  const { width, height } = await loadImageSize(url)
  const bounds = boundsExpression(spec, width, height)
  const layer = L.imageOverlay(url, bounds)
  return {
    layer,
    revoke: () => URL.revokeObjectURL(url),
  }
}