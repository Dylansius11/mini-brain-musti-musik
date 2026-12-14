import { Suspense, lazy, useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { api } from './api/client'
import { AppShell, type NavTab } from './components/layout/AppShell'
import { TooltipProvider } from './components/ui/Overlay'
import { TanyaScreen } from './screens/TanyaScreen'

const CommandPalette = lazy(() =>
  import('./components/layout/CommandPalette').then((m) => ({ default: m.CommandPalette })),
)

const DataScreen = lazy(() =>
  import('./screens/DataScreen').then((m) => ({ default: m.DataScreen })),
)
const AturanScreen = lazy(() =>
  import('./screens/AturanScreen').then((m) => ({ default: m.AturanScreen })),
)
const SkorScreen = lazy(() =>
  import('./screens/SkorScreen').then((m) => ({ default: m.SkorScreen })),
)
const KitScreen = lazy(() =>
  import('./screens/KitScreen').then((m) => ({ default: m.KitScreen })),
)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

function getInitialTab(): NavTab {
  if (typeof window === 'undefined') return 'tanya'
  const tab = new URLSearchParams(window.location.search).get('tab')
  if (tab === 'data' || tab === 'aturan' || tab === 'skor' || tab === 'tanya') {
    return tab
  }
  return 'tanya'
}

function ScreenFallback() {
  return (
    <div className="space-y-4">
      <div className="h-10 w-64 rounded-[12px] bg-bg-1 border border-line animate-pulse" />
      <div className="h-64 w-full rounded-[16px] bg-bg-1 border border-line animate-pulse" />
    </div>
  )
}

function AppInner() {
  const [activeTab, setActiveTab] = useState<NavTab>(getInitialTab)
  const [resetSignal, setResetSignal] = useState(0)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [queuedQuestion, setQueuedQuestion] = useState<{ id: number; text: string } | null>(null)
  const reduceMotion = useReducedMotion()

  const isKitMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('kit') === '1'

  const configQuery = useQuery({
    queryKey: ['config'],
    queryFn: () => api.getConfig(),
    staleTime: 300_000,
    retry: 0,
  })

  const today = configQuery.data?.today ?? '2026-12-14'
  const [asOf, setAsOf] = useState<string>(today)

  useEffect(() => {
    if (configQuery.data?.today) {
      setAsOf((current) => (current === '2026-12-14' ? configQuery.data!.today : current))
    }
  }, [configQuery.data?.today])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
        return
      }
      if (
        e.key === '/' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        const input = document.getElementById('ask-input')
        if (input) {
          e.preventDefault()
          input.focus()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleTabChange = (tab: NavTab) => {
    setActiveTab(tab)
    const url = new URL(window.location.href)
    url.searchParams.set('tab', tab)
    window.history.replaceState({}, '', url.toString())
  }

  return (
    <>
      <AppShell
        activeTab={activeTab}
        asOf={asOf}
        today={today}
        onAsOfChange={setAsOf}
        onTabChange={handleTabChange}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onResetComplete={() => {
          setAsOf(today)
          setResetSignal((n) => n + 1)
        }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={isKitMode ? 'kit' : activeTab}
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
            transition={
              reduceMotion
                ? { duration: 0.01 }
                : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }
            }
          >
            <Suspense fallback={<ScreenFallback />}>
              {isKitMode ? (
                <KitScreen />
              ) : activeTab === 'tanya' ? (
                <TanyaScreen
                  asOf={asOf}
                  resetSignal={resetSignal}
                  queuedQuestion={queuedQuestion}
                  onQueuedConsumed={() => setQueuedQuestion(null)}
                />
              ) : activeTab === 'data' ? (
                <DataScreen />
              ) : activeTab === 'aturan' ? (
                <AturanScreen
                  asOf={asOf}
                  onAsOfChange={setAsOf}
                  resetSignal={resetSignal}
                />
              ) : (
                <SkorScreen />
              )}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </AppShell>

      {paletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            open={paletteOpen}
            onOpenChange={setPaletteOpen}
            onSelectTab={handleTabChange}
            onAskQuestion={(text) => setQueuedQuestion({ id: Date.now(), text })}
          />
        </Suspense>
      )}
    </>
  )
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AppInner />
        </TooltipProvider>
      </QueryClientProvider>
    </MotionConfig>
  )
}

export default App
