import { useEffect, useState, type ReactNode } from 'react'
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
  PanelLeftClose,
  PanelLeftOpen,
  ChevronsUpDown,
} from 'lucide-react'
import { api, isMockMode } from '../../api/client'
import { cn } from '../../lib/format'
import { DateControl } from '../tanya/DateControl'
import { ModelPicker, useActiveProfile } from './ModelPicker'
import { Tooltip } from '../ui/Overlay'

export type NavTab = 'tanya' | 'data' | 'aturan' | 'skor'

const SIDEBAR_STORAGE_KEY = 'otakmini_sidebar_collapsed'

const NAV_ITEMS: Array<{
  id: NavTab
  label: string
  subtitle: string
  icon: typeof MessageSquareText
}> = [
  { id: 'tanya', label: 'Tanya', subtitle: 'Papan tuts & tanya jawab', icon: MessageSquareText },
  { id: 'data', label: 'Data', subtitle: 'Mentah vs bersih & banding', icon: Database },
  { id: 'aturan', label: 'Aturan', subtitle: 'K01-K20 & update chat', icon: ScrollText },
  { id: 'skor', label: 'Skor', subtitle: 'Banding model & biaya', icon: BarChart3 },
]

function getInitialCollapsed(): boolean {
  if (typeof window === 'undefined') return false
  if (window.innerWidth < 1024) return true
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

interface AppShellProps {
  activeTab: NavTab
  asOf: string
  today: string
  onAsOfChange: (next: string) => void
  onTabChange: (tab: NavTab) => void
  onOpenCommandPalette: () => void
  onResetComplete?: () => void
  children: ReactNode
}

export function AppShell({
  activeTab,
  asOf,
  today,
  onAsOfChange,
  onTabChange,
  onOpenCommandPalette,
  onResetComplete,
  children,
}: AppShellProps) {
  const mock = isMockMode()
  const reduceMotion = useReducedMotion()
  const queryClient = useQueryClient()
  const pendingQuery = useQuery({
    queryKey: ['proposals'],
    queryFn: () => api.getProposals(),
    retry: 0,
    staleTime: 10_000,
  })
  const pendingCount = (pendingQuery.data?.proposals ?? []).filter((p) => p.status === 'pending').length
  const [confirmingReset, setConfirmingReset] = useState(false)
  const [collapsed, setCollapsed] = useState<boolean>(getInitialCollapsed)

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // ignore storage errors
      }
      return next
    })
  }

  // Auto-collapse below 1024px and support `[` keyboard shortcut
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 1024) {
        setCollapsed(true)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '[' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault()
        toggleCollapsed()
      }
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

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

  const { active: activeProfile } = useActiveProfile()
  const modelLabel = activeProfile?.label ?? healthQuery.data?.model?.label ?? 'GPT-OSS 120B'
  const isHealthy = healthQuery.data?.ok === true
  const isOffline = !mock && healthQuery.isError

  const activeNavMeta = NAV_ITEMS.find((i) => i.id === activeTab) ?? NAV_ITEMS[0]

  const enableMockInUrl = () => {
    const url = new URL(window.location.href)
    url.searchParams.set('mock', '1')
    window.location.href = url.toString()
  }

  return (
    <div className="min-h-dvh flex bg-bg text-text">
      <a href="#main-content" className="skip-link">
        Loncat ke konten
      </a>

      {/* Persistent Collapsible Left Sidebar (md+) */}
      <motion.aside
        aria-label="Navigasi samping"
        initial={false}
        animate={{ width: collapsed ? 68 : 248 }}
        transition={
          reduceMotion
            ? { duration: 0.01 }
            : { type: 'spring', stiffness: 380, damping: 34 }
        }
        className="hidden md:flex flex-col shrink-0 sticky top-0 h-dvh border-r border-line bg-[#121212] z-30 overflow-x-hidden"
      >
        {/* Brand header inside sidebar */}
        <div
          className={cn(
            'flex items-center h-16 border-b border-line shrink-0',
            collapsed ? 'justify-center px-2' : 'justify-between px-4',
          )}
        >
          {!collapsed && (
            <button
              type="button"
              onClick={() => onTabChange('tanya')}
              className="flex flex-col items-start min-h-[44px] justify-center cursor-pointer group text-left overflow-hidden"
              aria-label="Otak Mini by Musti Musik"
            >
              <img
                src="/logo-musti-musik.png"
                alt="Musti Musik"
                className="h-5 w-auto max-w-[126px] object-contain opacity-95 group-hover:opacity-100"
              />
              <span className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-amber">
                Otak Mini
              </span>
            </button>
          )}

          <Tooltip
            content={collapsed ? 'Buka sidebar ([)' : 'Ciutkan sidebar ([)'}
          >
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? 'Buka sidebar' : 'Ciutkan sidebar'}
              aria-expanded={!collapsed}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-text-dim hover:text-text hover:bg-bg-2 transition-colors cursor-pointer shrink-0"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </Tooltip>
        </div>

        {/* Quick Command Palette Trigger */}
        <div className={cn('pt-3 pb-2 shrink-0', collapsed ? 'px-2' : 'px-3')}>
          {collapsed ? (
            <Tooltip content="Palet perintah (Ctrl+K)">
              <button
                type="button"
                onClick={onOpenCommandPalette}
                aria-label="Buka palet perintah (Ctrl+K)"
                className="flex h-11 w-full items-center justify-center rounded-[10px] border border-line bg-bg-1 text-text-dim hover:text-text hover:border-line-strong transition-colors cursor-pointer"
              >
                <Command className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Buka palet perintah (Ctrl+K)"
              className="flex h-10 w-full items-center justify-between gap-2 rounded-[10px] border border-line bg-bg-1 px-3 text-xs text-text-dim hover:text-text hover:border-line-strong transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 font-medium truncate">
                <Command className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                Cari cepat...
              </span>
              <kbd className="rounded border border-line-strong bg-bg-2 px-1.5 py-0.5 font-mono text-[10px] text-text-dim shrink-0">
                Ctrl K
              </kbd>
            </button>
          )}
        </div>

        {/* Primary Nav List */}
        <nav aria-label="Navigasi utama" className={cn('flex-1 py-2 space-y-1', collapsed ? 'px-2' : 'px-3')}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id

            const btn = (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={active ? 'page' : undefined}
                aria-label={collapsed ? item.label : undefined}
                className={cn(
                  'relative flex w-full items-center min-h-[44px] rounded-[11px] transition-colors cursor-pointer',
                  collapsed ? 'justify-center px-0' : 'gap-3 px-3',
                  active ? 'text-text' : 'text-text-dim hover:text-text hover:bg-bg-2/70',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={
                      reduceMotion
                        ? { duration: 0.01 }
                        : { type: 'spring', stiffness: 420, damping: 34 }
                    }
                    className="absolute inset-0 rounded-[11px] bg-amber/12 border border-amber/30"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 shrink-0">
                  <Icon
                    className={cn('w-[18px] h-[18px]', active ? 'text-amber' : 'text-text-dim')}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  {collapsed && item.id === 'aturan' && pendingCount > 0 && (
                    <span
                      className="absolute -right-1.5 -top-1.5 h-2.5 w-2.5 rounded-full bg-amber ring-2 ring-bg-1"
                      aria-label={`${pendingCount} usulan menunggu persetujuan`}
                    />
                  )}
                </span>
                {!collapsed && (
                  <div className="relative z-10 min-w-0 text-left">
                    <span className="block text-sm font-semibold leading-tight truncate">
                      {item.label}
                    </span>
                    <span className="block text-[11px] text-text-faint leading-tight truncate mt-0.5">
                      {item.subtitle}
                    </span>
                  </div>
                )}
                {!collapsed && item.id === 'aturan' && pendingCount > 0 && (
                  <span
                    className="relative z-10 ml-auto rounded-full bg-amber px-2 font-mono text-[11px] font-bold leading-5 text-ink"
                    aria-label={`${pendingCount} usulan menunggu persetujuan`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            )

            return collapsed ? (
              <Tooltip key={item.id} content={item.label}>
                {btn}
              </Tooltip>
            ) : (
              btn
            )
          })}
        </nav>

        {/* Bottom Status & Reset */}
        <div className={cn('border-t border-line py-3 space-y-2.5 shrink-0', collapsed ? 'px-2' : 'px-3')}>
          {/* Model Status Pill */}
          {isOffline ? (
            <div className="rounded-[12px] border border-line bg-bg-1 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2 w-2 rounded-full shrink-0 bg-st-conflict" aria-hidden="true" />
                  <span className="font-mono text-xs font-bold text-text truncate">{modelLabel}</span>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-text-faint shrink-0">
                  Offline
                </span>
              </div>
              <button
                type="button"
                onClick={enableMockInUrl}
                className="text-[11px] font-semibold text-amber hover:text-amber-hi underline underline-offset-2 cursor-pointer"
              >
                Pakai data contoh
              </button>
            </div>
          ) : collapsed ? (
            <ModelPicker
              trigger={
                <button
                  type="button"
                  title={`Model: ${modelLabel}. Klik untuk ganti`}
                  aria-label={`Ganti model, sekarang ${modelLabel}`}
                  className="flex h-10 w-full items-center justify-center rounded-[10px] border border-line bg-bg-1 cursor-pointer hover:border-line-strong"
                >
                  <span
                    className={cn('h-2.5 w-2.5 rounded-full', mock ? 'bg-amber' : isHealthy ? 'bg-ok' : 'bg-text-faint')}
                  />
                </button>
              }
            />
          ) : (
            <ModelPicker
              trigger={
                <button
                  type="button"
                  aria-label={`Ganti model, sekarang ${modelLabel}`}
                  className="flex w-full items-center justify-between gap-2 rounded-[12px] border border-line bg-bg-1 p-2.5 text-left transition-colors hover:border-line-strong cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={cn(
                        'h-2 w-2 rounded-full shrink-0',
                        mock ? 'bg-amber' : isHealthy ? 'bg-ok' : 'bg-text-faint',
                      )}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-xs font-bold text-text truncate">{modelLabel}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0 text-[10px] font-semibold uppercase tracking-[0.06em] text-text-faint">
                    {mock ? 'Contoh' : 'Aktif'}
                    <ChevronsUpDown className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </button>
              }
            />
          )}

          {/* Reset Demo */}
          {!collapsed ? (
            confirmingReset ? (
              <div className="rounded-[10px] border border-line-strong bg-bg-2 p-2.5 space-y-2 text-xs">
                <p className="text-text font-semibold m-0">Reset semua perubahan?</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={resetMutation.isPending}
                    onClick={() => resetMutation.mutate()}
                    className="flex-1 min-h-[32px] rounded-[8px] bg-amber font-bold text-ink cursor-pointer"
                  >
                    {resetMutation.isPending ? 'Mereset...' : 'Ya, reset'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="min-h-[32px] px-2.5 text-text-dim hover:text-text cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => setConfirmingReset(true)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-text-dim hover:text-text transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  Reset demo
                </button>
                <span className="font-mono text-[10px] text-text-faint">[ ciutkan</span>
              </div>
            )
          ) : (
            <Tooltip content="Reset demo">
              <button
                type="button"
                onClick={() => {
                  setCollapsed(false)
                  setConfirmingReset(true)
                }}
                aria-label="Reset demo"
                className="flex h-10 w-full items-center justify-center rounded-[10px] text-text-dim hover:text-text hover:bg-bg-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </Tooltip>
          )}
        </div>
      </motion.aside>

      {/* Main Column: Slim Top Context Bar + Content Canvas + Quiet Footer */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 border-b border-line bg-bg">
          <div className="page-wrap flex h-full items-center justify-between gap-3">
            {/* Left: Mobile Logo OR Desktop Breadcrumb */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => onTabChange('tanya')}
                className="md:hidden flex items-center min-h-[44px] cursor-pointer shrink-0"
                aria-label="Otak Mini by Musti Musik"
              >
                <img
                  src="/logo-musti-musik.png"
                  alt="Musti Musik"
                  className="h-4.5 w-auto max-w-[96px] object-contain"
                />
              </button>

              <div className="hidden md:flex items-center gap-2 text-sm min-w-0">
                <span className="text-text-faint font-medium">Otak Mini</span>
                <span className="text-text-faint" aria-hidden="true">/</span>
                <span className="font-bold text-text">{activeNavMeta.label}</span>
                <span className="hidden lg:inline text-xs text-text-dim ml-1 truncate">
                  · {activeNavMeta.subtitle}
                </span>
              </div>
            </div>

            {/* Right: Inline Context Controls (as_of date, calm mock/offline status) */}
            <div className="flex items-center gap-2 shrink-0">
              {(activeTab === 'tanya' || activeTab === 'aturan') && (
                <DateControl value={asOf} today={today} onChange={onAsOfChange} />
              )}

              {mock && (
                <span
                  role="status"
                  className="inline-flex items-center rounded-pill border border-amber/35 bg-amber/10 px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold text-amber whitespace-nowrap"
                >
                  <span className="sm:hidden">Contoh</span>
                  <span className="hidden sm:inline">Data contoh</span>
                </span>
              )}

              {isOffline && (
                <button
                  type="button"
                  onClick={enableMockInUrl}
                  className="inline-flex items-center gap-1.5 min-h-[38px] rounded-pill border border-amber/40 bg-amber/12 px-3 text-xs font-semibold text-amber hover:bg-amber/20 transition-colors cursor-pointer"
                >
                  <WifiOff className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="hidden sm:inline">API offline ·</span>
                  <span className="font-bold">Mode contoh</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main
          id="main-content"
          className="page-wrap flex-1 pt-7 sm:pt-8 pb-28 md:pb-14"
        >
          {children}
        </main>

        <footer className="border-t border-line bg-bg pb-20 md:pb-5 pt-4">
          <div className="page-wrap flex flex-wrap items-center justify-between gap-2 text-xs text-text-faint">
            <p className="m-0">Data fiktif. Dibuat untuk seleksi AI Engineer Musti Musik.</p>
            <div className="flex items-center gap-3">
              {mock && <span className="text-amber/80">Data contoh, bukan hasil nyata</span>}
              <button
                type="button"
                onClick={() => setConfirmingReset((v) => !v)}
                className="md:hidden text-text-dim hover:text-text min-h-[36px] cursor-pointer"
              >
                Reset demo
              </button>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile bottom tab bar (< 768px) */}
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
                <span className="relative">
                  <Icon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                  {item.id === 'aturan' && pendingCount > 0 && (
                    <span className="absolute -right-2 -top-1.5 min-w-[16px] rounded-full bg-amber px-1 text-center font-mono text-[10px] font-bold leading-4 text-ink">
                      {pendingCount}
                    </span>
                  )}
                </span>
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
