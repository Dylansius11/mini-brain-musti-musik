import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'motion/react'
import {
  MessageSquareText,
  Database,
  ScrollText,
  BarChart3,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react'
import { api, isMockMode } from '../../api/client'
import { cn } from '../../lib/format'

export type NavTab = 'tanya' | 'data' | 'aturan' | 'skor'

const NAV_ITEMS: Array<{
  id: NavTab
  label: string
  icon: typeof MessageSquareText
}> = [
  { id: 'tanya', label: 'Tanya', icon: MessageSquareText },
  { id: 'data', label: 'Data', icon: Database },
  { id: 'aturan', label: 'Aturan', icon: ScrollText },
  { id: 'skor', label: 'Skor', icon: BarChart3 },
]

interface AppShellProps {
  activeTab: NavTab
  onTabChange: (tab: NavTab) => void
  onResetComplete?: () => void
  children: ReactNode
}

export function AppShell({
  activeTab,
  onTabChange,
  onResetComplete,
  children,
}: AppShellProps) {
  const mock = isMockMode()
  const reduceMotion = useReducedMotion()
  const queryClient = useQueryClient()
  const [confirmingReset, setConfirmingReset] = useState(false)

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: () => api.getHealth(),
    retry: 0,
    staleTime: 30_000,
  })

  const resetMutation = useMutation({
    mutationFn: () => api.resetState(),
    onSuccess: () => {
      setConfirmingReset(false)
      void queryClient.invalidateQueries()
      onResetComplete?.()
    },
  })

  const modelLabel = healthQuery.data?.model?.label ?? 'GPT-OSS 120B'
  const isHealthy = healthQuery.data?.ok === true

  const enableMockInUrl = () => {
    const url = new URL(window.location.href)
    url.searchParams.set('mock', '1')
    window.location.href = url.toString()
  }

  return (
    <div className="min-h-dvh flex flex-col bg-bg text-text">
      <a href="#main-content" className="skip-link">
        Loncat ke konten
      </a>

      {mock && (
        <div
          role="status"
          className="w-full bg-amber/12 border-b border-amber/25 px-4 py-1.5 text-center text-xs font-semibold tracking-wide text-amber"
        >
          Data contoh, bukan hasil nyata
        </div>
      )}

      {!mock && healthQuery.isError && (
        <div
          role="alert"
          className="w-full bg-st-conflict/12 border-b border-st-conflict/30 px-4 py-2 text-xs text-text flex flex-wrap items-center justify-center gap-3"
        >
          <span className="inline-flex items-center gap-1.5 text-st-conflict font-semibold">
            <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            Server API belum aktif di localhost:8000.
          </span>
          <button
            type="button"
            onClick={enableMockInUrl}
            className="rounded-pill bg-amber px-3 py-1 text-xs font-bold text-ink hover:bg-amber-hi transition-colors cursor-pointer"
          >
            Buka mode contoh
          </button>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-line bg-bg/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 px-4 md:px-6">
          <button
            type="button"
            onClick={() => onTabChange('tanya')}
            className="flex items-center gap-3 min-h-[44px] text-left cursor-pointer group"
            aria-label="Otak Mini by Musti Musik, kembali ke beranda Tanya"
          >
            <img
              src="/logo-musti-musik.png"
              alt="Musti Musik"
              className="h-6 sm:h-7 w-auto max-w-[140px] object-contain opacity-95 group-hover:opacity-100 transition-opacity"
            />
            <span className="hidden sm:inline-block h-4 w-px bg-line-strong" aria-hidden="true" />
            <span className="hidden sm:inline-block text-xs font-bold uppercase tracking-[0.08em] text-text-dim">
              Otak Mini
            </span>
          </button>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-1"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative px-4 py-2.5 min-h-[44px] text-sm font-semibold transition-colors cursor-pointer',
                    active ? 'text-text' : 'text-text-dim hover:text-text',
                  )}
                >
                  {item.label}
                  {active && (
                    <motion.span
                      layoutId="nav-underline"
                      transition={
                        reduceMotion
                          ? { duration: 0.01 }
                          : { duration: 0.28, ease: [0.65, 0, 0.35, 1] }
                      }
                      className="absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-amber"
                    />
                  )}
                </button>
              )
            })}
          </nav>

          <div
            className="flex items-center gap-2 rounded-pill border border-line bg-bg-1 px-3 py-1.5 text-xs font-semibold text-text-dim"
            title={
              isHealthy
                ? `Model aktif: ${modelLabel}`
                : 'Menunggu koneksi server API'
            }
          >
            <span
              className={cn(
                'h-2 w-2 rounded-full shrink-0',
                isHealthy ? 'bg-ok' : 'bg-text-faint',
              )}
              aria-hidden="true"
            />
            <span className="font-mono text-[12px] text-text whitespace-nowrap">
              {modelLabel}
            </span>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="flex-1 mx-auto w-full max-w-[1240px] px-4 md:px-6 pt-6 pb-24 md:pb-12"
      >
        {children}
      </main>

      <footer className="border-t border-line bg-bg pb-20 md:pb-6 pt-5">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-4 md:px-6 text-xs text-text-dim">
          <p className="m-0">Data fiktif. Dibuat untuk seleksi AI Engineer.</p>

          <div className="flex items-center gap-2">
            {confirmingReset ? (
              <div className="flex items-center gap-2 rounded-pill border border-line-strong bg-bg-2 px-3 py-1">
                <span className="text-text">Reset semua perubahan?</span>
                <button
                  type="button"
                  disabled={resetMutation.isPending}
                  onClick={() => resetMutation.mutate()}
                  className="font-bold text-amber hover:text-amber-hi cursor-pointer min-h-[28px] px-1.5"
                >
                  {resetMutation.isPending ? 'Mereset...' : 'Ya, reset'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="text-text-dim hover:text-text cursor-pointer min-h-[28px] px-1"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-2 text-text-dim hover:text-text transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                Reset demo
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Navigasi bawah"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-line bg-bg/96 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-1 min-h-[56px] py-2 text-[11px] font-semibold transition-colors cursor-pointer',
                  active ? 'text-amber' : 'text-text-dim',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={
                      reduceMotion
                        ? { duration: 0.01 }
                        : { duration: 0.24, ease: [0.65, 0, 0.35, 1] }
                    }
                    className="absolute top-0 inset-x-5 h-[2px] rounded-full bg-amber"
                  />
                )}
                <Icon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
