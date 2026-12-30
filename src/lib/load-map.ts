import type { DatasetRecord, LoadedLayer, LoadedMap, MapConfig } from '../types'
import { defaultMapDir, parseFsmapRootConfig, parseMapConfig } from './map-config'
import { flattenMeta } from './meta'
import type { WorkspaceFs } from './workspace-fs'

function joinPath(...parts: string[]): string {
  return parts
    .map((part) => part.replace(/\\/g, '/').replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/')
}

async function readJson(fs: WorkspaceFs, path: string): Promise<unknown | null> {
  const text = await fs.readText(path)
  if (!text?.trim()) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new Error(`${path} ist kein gültiges JSON.`)
  }
}

export async function resolveMapDir(fs: WorkspaceFs): Promise<string> {
  const rootCfg = await readJson(fs, 'fsmap.config.json')
  const fromRoot = rootCfg ? parseFsmapRootConfig(rootCfg).mapDir : undefined
  const preferred = fromRoot || defaultMapDir()
  if (await fs.existsDir(preferred)) return preferred
  if (await fs.readText('map.config.json')) return ''
  throw new Error(
    `Kein Kartenordner gefunden. Erwartet wird „${preferred}/map.config.json“ im Workspace-Stamm.`,
  )
}

function featureLocIds(collection: GeoJSON.FeatureCollection): string[] {
  const ids: string[] = []
  for (const feature of collection.features) {
    const locId = feature.properties && typeof feature.properties.locId === 'string'
      ? feature.properties.locId.trim()
      : ''
    if (locId) ids.push(locId)
  }
  return ids
}

async function loadRecord(fs: WorkspaceFs, locId: string): Promise<DatasetRecord | null> {
  if (!(await fs.existsDir(locId))) return null
  const rawUnknown = await readJson(fs, joinPath(locId, 'meta.json'))
  const raw = rawUnknown && typeof rawUnknown === 'object' && rawUnknown !== null
    ? (rawUnknown as Record<string, unknown>)
    : {}
  const children = await fs.listNames(locId)
  const attachments = children
    .filter((entry) => entry.kind === 'file' && entry.name !== 'meta.json')
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'de'))
  return {
    locId,
    folderName: locId,
    meta: flattenMeta(raw, locId),
    raw,
    attachments,
  }
}

export async function loadMapWorkspace(fs: WorkspaceFs): Promise<LoadedMap> {
  const mapDir = await resolveMapDir(fs)
  const configPath = joinPath(mapDir, 'map.config.json')
  const rawConfig = await readJson(fs, configPath)
  if (!rawConfig) {
    throw new Error(`${configPath} fehlt.`)
  }
  const config: MapConfig = parseMapConfig(rawConfig, mapDir || defaultMapDir())
  config.mapDir = mapDir

  const warnings: string[] = []
  const layers: LoadedLayer[] = []
  const locIds = new Set<string>()

  for (const layer of config.layers) {
    const path = joinPath(mapDir, layer.file)
    const raw = await readJson(fs, path)
    if (!raw || typeof raw !== 'object') {
      warnings.push(`Ebene „${layer.label}“: ${path} fehlt.`)
      continue
    }
    const collection = raw as GeoJSON.FeatureCollection
    if (collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
      warnings.push(`Ebene „${layer.label}“: ${path} ist keine FeatureCollection.`)
      continue
    }
    for (const locId of featureLocIds(collection)) locIds.add(locId)
    layers.push({ config: layer, geojson: collection })
  }

  const records = new Map<string, DatasetRecord>()
  for (const locId of locIds) {
    const record = await loadRecord(fs, locId)
    if (record) records.set(locId, record)
  }

  return { config, configPath, layers, records, warnings }
}

export async function reloadRecord(
  fs: WorkspaceFs,
  locId: string,
): Promise<DatasetRecord | null> {
  return loadRecord(fs, locId)
}

export function mapJoin(...parts: string[]): string {
  return joinPath(...parts)
}
