'use client'

import { useState } from 'react'
import CostCalculator, { TransportModeIcon } from '@/components/CostCalculator'
import { createClient } from '@/lib/supabase/client'
import { saveCatalogueItem } from '@/lib/discover/save'
import type { CostEstimate, CostEstimateInput, TransportMode } from '@/lib/costing/types'
import type { CatalogueItem } from '@/lib/discover/types'

const MODE_LABEL: Record<TransportMode, string> = {
  car: 'By car',
  train: 'By train',
  coach: 'By coach',
  flight: 'By air',
  ferry: 'By ferry',
  walk_or_local: 'On foot',
}

export interface PanelOption {
  mode: TransportMode
  input: CostEstimateInput
}

/** The cost calculator for one catalogue experience, with a choice of how to get there. */
export default function ExperienceCostPanel({
  item,
  options,
  basisNote,
}: {
  item: CatalogueItem
  options: PanelOption[]
  basisNote: string
}) {
  const [mode, setMode] = useState<TransportMode>(options[0].mode)
  const current = options.find((o) => o.mode === mode) ?? options[0]

  async function save(input: CostEstimateInput, estimate: CostEstimate): Promise<string> {
    const outcome = await saveCatalogueItem(createClient(), item, { input, result: estimate })
    switch (outcome.kind) {
      case 'saved':
        return outcome.scenarioNote
          ? `Saved to your experiences. ${outcome.scenarioNote}`
          : 'Saved to your experiences.'
      case 'guest':
        return 'Saved on this device. Create a free account to keep it everywhere.'
      case 'already':
        return 'Already in your experiences.'
      default:
        return outcome.message
    }
  }

  return (
    <div>
      {options.length > 1 ? (
        <div role="tablist" aria-label="How you would travel" className="mb-4 inline-flex rounded-full bg-night-800 border border-night-700 p-1">
          {options.map((o) => (
            <button
              key={o.mode}
              role="tab"
              type="button"
              aria-selected={o.mode === mode}
              onClick={() => setMode(o.mode)}
              className={`inline-flex h-9 items-center gap-1.5 px-3.5 rounded-full text-sm font-medium transition-colors ${
                o.mode === mode ? 'bg-sky-400 text-night-950' : 'text-mist-muted hover:text-mist'
              }`}
            >
              <TransportModeIcon mode={o.mode} className="h-3.5 w-3.5" />
              {MODE_LABEL[o.mode]}
            </button>
          ))}
        </div>
      ) : null}
      <CostCalculator
        key={current.mode}
        title={item.title}
        initial={current.input}
        basisNote={basisNote}
        extraUnknown={item.extraUnknown}
        onSave={save}
        saveLabel="Save with this estimate"
      />
    </div>
  )
}
