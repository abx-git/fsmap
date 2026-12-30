import { useState } from 'react'
import type { MapLayerConfig } from '../types'

type LayerControlProps = {
  layers: MapLayerConfig[]
  visible: Record<string, boolean>
  onToggle: (id: string) => void
}

export function LayerControl({ layers, visible, onToggle }: LayerControlProps) {
  const [open, setOpen] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 768,
  )

  return (
    <div className="pointer-events-auto w-full rounded-lg border border-zinc-200 bg-white/95 p-2 shadow-md backdrop-blur md:w-64">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500"
      >
        Ebenen
        <span className="normal-case tracking-normal text-zinc-400">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <ul className="mt-1 space-y-0.5">
          {layers.map((layer) => (
            <li key={layer.id}>
              <label className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-sm text-zinc-800 hover:bg-zinc-50">
                <input
                  type="checkbox"
                  checked={visible[layer.id] !== false}
                  onChange={() => onToggle(layer.id)}
                />
                <span>{layer.label}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
