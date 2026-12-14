import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import * as RadixDialog from '@radix-ui/react-dialog'
import {
  Search,
  MessageSquareText,
  Database,
  ScrollText,
  BarChart3,
  CornerDownLeft,
} from 'lucide-react'
import { STATIC_SAMPLES } from '../../data/staticCatalog'
import { cn } from '../../lib/format'
import type { NavTab } from './AppShell'

interface PaletteItem {
  id: string
  group: 'Layar' | 'Pertanyaan tim'
  label: string
  hint?: string
  action: () => void
}

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectTab: (tab: NavTab) => void
  onAskQuestion: (question: string) => void
}

const SCREEN_ICONS: Record<NavTab, typeof MessageSquareText> = {
  tanya: MessageSquareText,
  data: Database,
  aturan: ScrollText,
  skor: BarChart3,
}

export function CommandPalette({
  open,
  onOpenChange,
  onSelectTab,
  onAskQuestion,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIndex(0)
    }
  }, [open])

  const allItems = useMemo<PaletteItem[]>(() => {
    const navItems: PaletteItem[] = (
      [
        { tab: 'tanya', label: 'Tanya', hint: 'Papan tuts aturan & tanya jawab' },
        { tab: 'data', label: 'Data', hint: 'Mentah vs bersih, pencocokan nama, pembayaran' },
        { tab: 'aturan', label: 'Aturan', hint: 'Daftar K01-K20 & update dari chat' },
        { tab: 'skor', label: 'Skor', hint: 'Akurasi 3 run, peta lulus, biaya' },
      ] as Array<{ tab: NavTab; label: string; hint: string }>
    ).map((entry) => ({
      id: `nav-${entry.tab}`,
      group: 'Layar',
      label: entry.label,
      hint: entry.hint,
      action: () => {
        onSelectTab(entry.tab)
        onOpenChange(false)
      },
    }))

    const qItems: PaletteItem[] = STATIC_SAMPLES.map((q) => ({
      id: `q-${q.id}`,
      group: 'Pertanyaan tim',
      label: q.text,
      hint: `Q${String(q.id).padStart(2, '0')}`,
      action: () => {
        onSelectTab('tanya')
        onAskQuestion(q.text)
        onOpenChange(false)
      },
    }))

    return [...navItems, ...qItems]
  }, [onSelectTab, onAskQuestion, onOpenChange])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return allItems
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint && item.hint.toLowerCase().includes(q)),
    )
  }, [allItems, query])

  const clampedIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1))

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => Math.min(filtered.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter' && filtered[clampedIndex]) {
      e.preventDefault()
      filtered[clampedIndex].action()
    }
  }

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-black/72" />
        <RadixDialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[12vh] z-50 w-[92vw] max-w-[600px] -translate-x-1/2 overflow-hidden rounded-[16px] border border-line-strong bg-bg-1 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.9)]"
        >
          <RadixDialog.Title className="sr-only">
            Palet perintah cepat
          </RadixDialog.Title>

          <div className="flex items-center gap-3 border-b border-line px-4 py-3">
            <Search className="w-4 h-4 text-amber shrink-0" strokeWidth={2} aria-hidden="true" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActiveIndex(0)
              }}
              onKeyDown={handleKeyDown}
              placeholder="Loncat ke layar atau cari 21 pertanyaan tim..."
              aria-label="Cari layar atau pertanyaan"
              className="flex-1 bg-transparent text-sm text-text placeholder:text-text-faint focus:outline-none"
            />
            <kbd className="rounded border border-line-strong bg-bg-2 px-1.5 py-0.5 font-mono text-[10px] text-text-dim">
              ESC
            </kbd>
          </div>

          <div className="max-h-[56dvh] overflow-y-auto p-2 space-y-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-text-dim m-0">
                Tidak ada layar atau pertanyaan yang cocok dengan &ldquo;{query}&rdquo;.
              </p>
            ) : (
              filtered.map((item, idx) => {
                const isSelected = idx === clampedIndex
                const prevGroup = idx > 0 ? filtered[idx - 1].group : null
                const showGroupHeader = item.group !== prevGroup
                const tabId = item.id.startsWith('nav-')
                  ? (item.id.slice(4) as NavTab)
                  : null
                const NavIcon = tabId ? SCREEN_ICONS[tabId] : null

                return (
                  <div key={item.id}>
                    {showGroupHeader && (
                      <div className="px-3 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-text-faint">
                        {item.group}
                      </div>
                    )}
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.action}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-[10px] px-3 py-2.5 min-h-[44px] text-left transition-colors cursor-pointer',
                        isSelected
                          ? 'bg-amber/14 text-text'
                          : 'text-text-dim hover:bg-bg-2 hover:text-text',
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {NavIcon ? (
                          <NavIcon
                            className={cn(
                              'w-4 h-4 shrink-0',
                              isSelected ? 'text-amber' : 'text-text-faint',
                            )}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        ) : (
                          <span className="font-mono text-[11px] font-bold text-amber shrink-0 w-7">
                            {item.hint}
                          </span>
                        )}
                        <div className="min-w-0">
                          <span className="block text-sm font-semibold text-text truncate">
                            {item.label}
                          </span>
                          {NavIcon && item.hint && (
                            <span className="block text-xs text-text-dim truncate">
                              {item.hint}
                            </span>
                          )}
                        </div>
                      </div>

                      {isSelected && (
                        <CornerDownLeft
                          className="w-3.5 h-3.5 text-amber shrink-0"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
