import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'motion/react'
import {
  MessageSquareText,
  Database,
  ScrollText,
  BarChart3,
  RotateCcw,
  Command,
  WifiOff,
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
  onOpenCommandPalette: () => void
  onResetComplete?: () => void
  children: ReactNode
}

export function AppShell({
  activeTab,
  onTabChange,
  onOpenCommandPalette,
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
  const isOffline = !mock && healthQuery.isError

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

      <header className="sticky top-0 z-30 border-b border-line bg-bg/95">
        <div className="page-container flex h-16 items-center justify-between gap-4">
          {/* Left: Brand */}
          <button
            type="button"
            onClick={() => onTabChange('tanya')}
            className="flex items-center gap-3 min-h-[44px] text-left cursor-pointer group shrink-0"
            aria-label="Otak Mini by Musti Musik, kembali ke Tanya"
          >
            <img
              src="/logo-musti-musik.png"
              alt="Musti Musik"
              className="h-5 sm:h-6 w-auto max-w-[136px] object-contain opacity-95 group-hover:opacity-100 transition-opacity"
            />
            <span
              className="hidden sm:inline-block h-4 w-px bg-line-strong"
              aria-hidden="true"
            />
            <span className="hidden sm:inline-block text-xs font-bold uppercase tracking-[0.08em] text-text-dim">
              Otak Mini
            </span>
          </button>

          {/* Middle: Desktop Nav */}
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
                          : { type: 'spring', stiffness: 420, damping: 34 }
                      }
                      className="absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-amber"
                    />
                  )}
                </button>
              )
            })}
          </nav>

          {/* Right: Command trigger + Model/Status pill */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Buka palet perintah (Ctrl+K)"
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[36px] rounded-pill border border-line bg-bg-1 px-3 text-xs font-semibold text-text-dim hover:text-text hover:border-line-strong transition-colors cursor-pointer"
            >
              <Command className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="font-mono text-[11px]">Ctrl K</span>
            </button>

            {isOffline ? (
              <button
                type="button"
                onClick={enableMockInUrl}
                title="Server API belum aktif. Klik untuk membuka mode data contoh."
                className="inline-flex items-center gap-2 min-h-[36px] rounded-pill border border-amber/35 bg-amber/10 px-3 py-1 text-xs font-semibold text-amber hover:bg-amber/18 transition-colors cursor-pointer"
              >
                <WifiOff className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden sm:inline">API offline ·</span>
                <span className="font-bold">Buka mode contoh</span>
              </button>
            ) : (
              <div
                className="flex items-center gap-2 rounded-pill border border-line bg-bg-1 px-3 py-1.5 text-xs font-semibold text-text-dim"
                title={
                  mock
                    ? 'Mode contoh aktif (data contoh, bukan hasil nyata)'
                    : isHealthy
                      ? `Model aktif: ${modelLabel}`
                      : 'Memeriksa server API'
                }
              >
                <span
                  className={cn(
                    'h-2 w-2 rounded-full shrink-0',
                    mock ? 'bg-amber' : isHealthy ? 'bg-ok' : 'bg-text-faint',
                  )}
                  aria-hidden="true"
                />
                <span className="font-mono text-[12px] text-text whitespace-nowrap">
                  {modelLabel}
                </span>
                {mock && (
                  <span className="hidden lg:inline text-[11px] font-semibold text-amber">
                    · Contoh
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Slim calm mock notice aligned inside the container */}
        {mock && (
          <div
            role="status"
            className="border-t border-amber/20 bg-amber/[0.07]"
          >
            <div className="page-container py-1 text-xs font-medium text-amber flex items-center justify-between gap-2">
              <span>Data contoh, bukan hasil nyata</span>
              <span className="hidden sm:inline font-mono text-[11px] text-amber/80">
                ?mock=1
              </span>
            </div>
          </div>
        )}
      </header>

      <main
        id="main-content"
        className="flex-1 page-container pt-8 sm:pt-10 pb-28 md:pb-16"
      >
        {children}
      </main>

      <footer className="border-t border-line bg-bg pb-20 md:pb-6 pt-5">
        <div className="page-container flex flex-wrap items-center justify-between gap-3 text-xs text-text-dim">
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
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-line bg-bg/96 pb-[env(safe-area-inset-bottom)]"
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
                        : { type: 'spring', stiffness: 420, damping: 34 }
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
