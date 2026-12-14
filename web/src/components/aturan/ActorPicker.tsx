import { UserRound } from 'lucide-react'
import type { Person } from '../../api/types'
import { cn } from '../../lib/format'

export function describeAuthority(person: Person): string {
  if (person.can_decide.includes('*')) return 'semua aturan'
  if (person.can_decide.length === 0) return 'tidak ada (hanya mengusulkan)'
  return person.can_decide.join(', ')
}

function scopeLabel(person: Person): string {
  if (person.can_decide.includes('*')) return 'semua aturan'
  if (person.can_decide.length === 0) return 'tanpa wewenang'
  return `${person.can_decide.length} domain`
}

interface ActorPickerProps {
  people: Person[]
  actor: string
  onChange: (name: string) => void
}

/**
 * Chooses who is clicking Setujui / Tolak. The server checks the name against
 * data/people.yaml; the picker only makes that rule visible.
 */
export function ActorPicker({ people, actor, onChange }: ActorPickerProps) {
  const current = people.find((p) => p.name === actor)

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.08em] text-text-dim">
        <UserRound className="w-3.5 h-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
        <span id="actor-label">Bertindak sebagai</span>
      </div>

      <div role="radiogroup" aria-labelledby="actor-label" className="flex flex-wrap gap-2">
        {people.map((p) => {
          const selected = p.name === actor
          return (
            <button
              key={p.name}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(p.name)}
              className={cn(
                'inline-flex min-h-[40px] flex-col items-start justify-center rounded-[12px] border px-3 py-1 text-left transition-colors cursor-pointer',
                selected
                  ? 'border-amber/60 bg-amber/12 text-text'
                  : 'border-line-strong bg-bg-2 text-text-dim hover:text-text hover:bg-bg-3',
              )}
            >
              <span className="text-xs font-bold leading-tight">{p.name}</span>
              <span className="text-[10px] leading-tight text-text-faint">{scopeLabel(p)}</span>
            </button>
          )
        })}
      </div>

      {current && (
        <p className="m-0 text-xs text-text-dim leading-relaxed">
          <span className="font-semibold text-text">{current.name}</span> boleh memutuskan:{' '}
          <span className="font-mono text-text">{describeAuthority(current)}</span>
        </p>
      )}
    </div>
  )
}
