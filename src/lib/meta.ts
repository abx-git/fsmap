import type { DatasetRecord, FlatMeta } from '../types'

const SYSTEM_SKIP = new Set(['files', 'sync', 'schemaVersion'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function assignScalars(target: FlatMeta, source: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(source)) {
    if (SYSTEM_SKIP.has(key) || key === 'data') continue
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
      target[key] = value
    }
  }
}

/** Hilfsfunktion zum Einlesen verschachtelter JSON-Stammdaten (legacy / Tests). */
export function flattenMeta(raw: unknown, folderName: string): FlatMeta {
  const src = isRecord(raw) ? raw : {}
  const flat: FlatMeta = {}
  if (isRecord(src.data)) assignScalars(flat, src.data)
  assignScalars(flat, src)
  const locId =
    (typeof src.locId === 'string' && src.locId.trim()) ||
    (typeof flat.locId === 'string' && String(flat.locId).trim()) ||
    folderName
  flat.locId = locId
  if (typeof src.bezeichnung === 'string') flat.bezeichnung = src.bezeichnung
  if (typeof src.kategorie === 'string') flat.kategorie = src.kategorie
  if (typeof src.notes === 'string') flat.notes = src.notes
  return flat
}

export function metaField(meta: FlatMeta | undefined, field: string | undefined): string {
  if (!meta || !field) return ''
  const value = meta[field]
  if (value === null || value === undefined) return ''
  return String(value)
}

export function recordLabel(record: DatasetRecord | undefined, locId: string): string {
  if (!record) return locId
  const kennzeichen = typeof record.meta.kennzeichen === 'string' ? record.meta.kennzeichen.trim() : ''
  const bezeichnung = typeof record.meta.bezeichnung === 'string' ? record.meta.bezeichnung.trim() : ''
  if (kennzeichen) return `${locId} · ${kennzeichen}`
  if (bezeichnung) return `${locId} · ${bezeichnung}`
  return locId
}

export function tooltipHtml(record: DatasetRecord | undefined, locId: string, layerLabel: string): string {
  const title = escapeHtml(recordLabel(record, locId))
  const status = record ? metaField(record.meta, 'status') : ''
  const pruefdatum = record ? metaField(record.meta, 'pruefdatum') : ''
  const bits = [escapeHtml(layerLabel)]
  if (status) bits.push(escapeHtml(status))
  if (pruefdatum) bits.push(`Prüfung ${escapeHtml(pruefdatum)}`)
  return `<strong>${title}</strong><br><span>${bits.join(' · ')}</span>`
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
