import { useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { AppShell, type NavTab } from './components/layout/AppShell'
import { TooltipProvider } from './components/ui/Overlay'
import { KitScreen } from './screens/KitScreen'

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

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>(getInitialTab)
  const isKitMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('kit') === '1'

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
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AppShell activeTab={activeTab} onTabChange={handleTabChange}>
            {isKitMode ? (
              <KitScreen />
            ) : (
              <section className="py-12">
                <h1 className="text-[2rem] font-extrabold tracking-tight">
                  Otak Mini <span className="text-amber">Musti Musik</span>
                </h1>
                <p className="mt-2 text-text-dim">
                  Halaman aktif: <span className="font-mono text-text">{activeTab}</span>
                </p>
              </section>
            )}
          </AppShell>
        </TooltipProvider>
      </QueryClientProvider>
    </MotionConfig>
  )
}

export default App
