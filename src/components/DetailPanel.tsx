import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import type { DatasetRecord, FlatMeta } from '../types'

type DetailPanelProps = {
  locId: string
  record: DatasetRecord | undefined
  onClose: () => void
  canEdit?: boolean
  saving?: boolean
  onSave?: (fields: Partial<FlatMeta>) => void
  onDelete?: () => void
  onDuplicate?: () => void
  objectIndex?: number
  objectCount?: number
  onStepObject?: (delta: -1 | 1) => void
}

const FIELDS: { key: keyof FlatMeta; label: string; multiline?: boolean }[] = [
  { key: 'bezeichnung', label: 'Bezeichnung' },
  { key: 'kategorie', label: 'Kategorie' },
  { key: 'status', label: 'Status' },
  { key: 'kennzeichen', label: 'Kennzeichen' },
  { key: 'pruefdatum', label: 'Prüfdatum' },
  { key: 'notes', label: 'Notizen', multiline: true },
]

function metaToForm(meta: FlatMeta | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const { key } of FIELDS) {
    const value = meta?.[key]
    out[key] = value != null ? String(value) : ''
  }
  return out
}

export function DetailPanel({
  locId,
  record,
  onClose,
  canEdit,
  saving,
  onSave,
  onDelete,
  onDuplicate,
  objectIndex = -1,
  objectCount = 0,
  onStepObject,
}: DetailPanelProps) {
  const [form, setForm] = useState(() => metaToForm(record?.meta))

  useEffect(() => {
    setForm(metaToForm(record?.meta))
  }, [locId, record])

  const dirty = FIELDS.some(({ key }) => form[key] !== metaToForm(record?.meta)[key])
  const pagerLabel =
    objectCount === 0
      ? null
      : objectIndex >= 0
        ? `${objectIndex + 1} / ${objectCount}`
        : `— / ${objectCount}`

  return (
    <aside className="flex h-full min-h-0 w-full flex-col border-l border-zinc-200 bg-white">
      <div className="flex shrink-0 items-start justify-between gap-2 border-b border-zinc-200 px-3 py-2">
        <div className="min-w-0">
          <p className="font-mono text-sm font-semibold text-zinc-900">{locId}</p>
          <p className="truncate text-xs text-zinc-500">
            Stammdaten in der GeoPackage (Spalte <span className="font-mono">loc_id</span>)
          </p>
          {pagerLabel && onStepObject && (
            <div className="mt-2 flex items-center gap-1">
              <button
                type="button"
                className="rounded border border-zinc-200 p-0.5 text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                title="Vorheriges Objekt in der Ebene"
                aria-label="Vorheriges Objekt"
                disabled={objectCount <= 1}
                onClick={() => onStepObject(-1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[4rem] text-center font-mono text-xs text-zinc-600">
                {pagerLabel}
              </span>
              <button
                type="button"
                className="rounded border border-zinc-200 p-0.5 text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                title="Nächstes Objekt in der Ebene"
                aria-label="Nächstes Objekt"
                disabled={objectCount <= 1}
                onClick={() => onStepObject(1)}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <span className="text-[10px] text-zinc-400">in aktiver Ebene</span>
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {canEdit && onDuplicate && (
            <button
              type="button"
              onClick={onDuplicate}
              className="rounded-md border border-teal-200 px-2 py-1 text-[11px] font-medium text-teal-800 hover:bg-teal-50"
            >
              Duplizieren
            </button>
          )}
          {canEdit && onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="rounded-md border border-red-200 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
            >
              Aus Karte entfernen
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
            aria-label="Seitenpanel schließen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-3 text-sm">
        {!record && (
          <p className="text-zinc-600">
            Für <span className="font-mono">{locId}</span> sind noch keine Metadaten in der
            GeoPackage hinterlegt. {canEdit ? 'Felder ausfüllen und speichern.' : ''}
          </p>
        )}

        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!canEdit || !onSave || !dirty) return
            const fields: Partial<FlatMeta> = { locId }
            for (const { key } of FIELDS) {
              fields[key] = form[key] ?? ''
            }
            onSave(fields)
          }}
        >
          {FIELDS.map(({ key, label, multiline }) => (
            <div key={key}>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                {label}
              </label>
              {multiline ? (
                <textarea
                  rows={3}
                  disabled={!canEdit || saving}
                  value={form[key] ?? ''}
                  onChange={(event) => setForm((prev) => ({ ...prev, [key]: event.target.value }))}
                  className="w-full rounded-md border border-zinc-300 px-2 py-1.5 text-sm disabled:bg-zinc-50"
                />
              ) : (
                <input
                  type="text"
                  disabled={!canEdit || saving}
                  value={form[key] ?? ''}
                  onChange={(event) => setForm((prev) => ({ ...prev, [key]: event.target.value }))}
                  className="w-full rounded-md border border-zinc-300 px-2 py-1.5 text-sm disabled:bg-zinc-50"
                />
              )}
            </div>
          ))}

          {canEdit && onSave && (
            <button
              type="submit"
              disabled={!dirty || saving}
              className="w-full rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? 'Speichern…' : 'In GeoPackage speichern'}
            </button>
          )}
          {!canEdit && (
            <p className="text-xs text-zinc-500">
              Bearbeiten nur mit Schreibzugriff auf den Workspace (Ordner öffnen, nicht nur
              Beispiel).
            </p>
          )}
        </form>
      </div>
    </aside>
  )
}