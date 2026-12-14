import { useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { api } from './api/client'
import { AppShell, type NavTab } from './components/layout/AppShell'
import { TooltipProvider } from './components/ui/Overlay'
import { KitScreen } from './screens/KitScreen'
import { TanyaScreen } from './screens/TanyaScreen'
import { DataScreen } from './screens/DataScreen'
import { AturanScreen } from './screens/AturanScreen'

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

function AppInner() {
  const [activeTab, setActiveTab] = useState<NavTab>(getInitialTab)
  const [resetSignal, setResetSignal] = useState(0)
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
    <AppShell
      activeTab={activeTab}
      onTabChange={handleTabChange}
      onResetComplete={() => {
        setAsOf(today)
        setResetSignal((n) => n + 1)
      }}
    >
      {isKitMode ? (
        <KitScreen />
      ) : activeTab === 'tanya' ? (
        <TanyaScreen
          asOf={asOf}
          today={today}
          onAsOfChange={setAsOf}
          resetSignal={resetSignal}
        />
      ) : activeTab === 'data' ? (
        <DataScreen />
      ) : activeTab === 'aturan' ? (
        <AturanScreen
          asOf={asOf}
          today={today}
          onAsOfChange={setAsOf}
          resetSignal={resetSignal}
        />
      ) : (
        <section className="py-12">
          <h1 className="text-[2rem] font-extrabold tracking-tight">
            Halaman <span className="text-amber">{activeTab}</span>
          </h1>
        </section>
      )}
    </AppShell>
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
