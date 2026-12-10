import { Fragment, useEffect, useLayoutEffect } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { BarChart3, BookOpen, Home, Layers, RefreshCw, Search, Settings as Cog, Sparkles } from 'lucide-react'
import { useStore, type View } from './store'
import { Background } from './components/Background'
import { Ticker } from './components/Ticker'
import { CardDetail } from './components/CardDetail'
import { Toasts } from './components/Toasts'
import { HomeView } from './views/HomeView'
import { SearchView } from './views/SearchView'
import { CollectionView } from './views/CollectionView'
import { BinderView } from './views/BinderView'
import { SettingsView } from './views/SettingsView'
import { StatsView } from './views/StatsView'
import { popBack } from './lib/back'
import { hexToRgb, tap } from './lib/util'
import { useViewport } from './lib/useSize'

const NAV: { id: View; label: string; icon: typeof Home; title: string }[] = [
  { id: 'home', label: 'Home', icon: Home, title: 'Dashboard' },
  { id: 'search', label: 'Add', icon: Search, title: 'Add cards' },
  { id: 'collection', label: 'Cards', icon: Layers, title: 'Collection' },
  { id: 'stats', label: 'Stats', icon: BarChart3, title: 'Insights' },
  { id: 'binder', label: 'Binders', icon: BookOpen, title: 'Binders' },
  { id: 'settings', label: 'Settings', icon: Cog, title: 'Settings' },
]

function ThemeSync() {
  const s = useStore((x) => x.settings)
  useLayoutEffect(() => {
    const r = document.documentElement.style
    r.setProperty('--blur', `${s.blur}px`)
    r.setProperty('--glass-alpha', String(s.opacity))
    r.setProperty('--sat', `${s.saturation}%`)
    r.setProperty('--tint-rgb', hexToRgb(s.tint))
    r.setProperty('--accent', s.accent)
    r.setProperty('--accent-rgb', hexToRgb(s.accent))
    r.setProperty('--border-alpha', String(s.border))
    r.setProperty('--radius', `${s.radius}px`)
    r.setProperty('--frost-opacity', s.frost ? '0.07' : '0')
    document.documentElement.classList.toggle('frost', s.frost)
    document.documentElement.classList.toggle('reduced', s.motion === 'reduced')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#070914')
  }, [s])
  return null
}

function useNativeIntegration() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => undefined)
    const sub = CapApp.addListener('backButton', () => {
      if (popBack()) return
      const st = useStore.getState()
      if (st.view !== 'home') st.setView('home')
      else CapApp.minimizeApp()
    })
    return () => {
      sub.then((h) => h.remove())
    }
  }, [])
}

function useAutoRefresh() {
  const mins = useStore((s) => s.settings.autoRefreshMin)
  const hydrated = useStore((s) => s.hydrated)
  useEffect(() => {
    if (!hydrated || !mins) return
    const due = () => {
      const st = useStore.getState()
      if (document.visibilityState === 'visible' && st.cards.length && Date.now() - st.lastRefresh > mins * 60_000) {
        st.refreshPrices()
      }
    }
    due()
    const t = setInterval(due, 60_000)
    document.addEventListener('visibilitychange', due)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', due)
    }
  }, [mins, hydrated])
}

export default function App() {
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const hydrated = useStore((s) => s.hydrated)
  const reduced = useStore((s) => s.settings.motion === 'reduced')
  // every price is formatted in the display currency; redraw everything when it changes
  const currency = useStore((s) => s.settings.currency)
  useStore((s) => s.fx.updatedAt)
  const refreshing = useStore((s) => s.refreshing)
  const vp = useViewport()
  useNativeIntegration()
  useAutoRefresh()

  const current = NAV.find((n) => n.id === view)!
  // the binder needs every pixel of height on short (landscape phone) screens
  const compactChrome = view === 'binder' && vp.h < 600

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <ThemeSync />
      <Background />
      <Fragment key={currency}>
      <div className="app">
        <nav className="nav glass" aria-label="Main">
          <div className="brand-mark"><Sparkles size={22} color="var(--accent)" /> CoreCard</div>
          {NAV.map((n) => {
            const active = view === n.id
            const Icon = n.icon
            return (
              <button
                key={n.id}
                className="nav-btn"
                aria-current={active ? 'page' : undefined}
                aria-label={n.label}
                onClick={() => { if (!active) { tap(); setView(n.id) } }}
              >
                {active && <motion.span layoutId="nav-pill" className="pill" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
                <motion.span animate={{ scale: active ? 1.1 : 1, y: active ? -1 : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }} style={{ display: 'flex' }}>
                  <Icon size={22} />
                </motion.span>
                <span className="nav-label">{n.label}</span>
              </button>
            )
          })}
          <div className="spacer" />
        </nav>

        <main className="main">
          {!compactChrome && (
            <>
              <header className="topbar">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.h1 key={current.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                    {current.title}
                  </motion.h1>
                </AnimatePresence>
                {refreshing && <RefreshCw size={18} className="spin muted" aria-label="Refreshing prices" />}
              </header>
              <Ticker />
            </>
          )}
          <div className="scroll" style={view === 'binder' ? { overflowY: 'hidden', display: 'flex', flexDirection: 'column' } : undefined}>
            {!hydrated ? (
              <div className="empty"><RefreshCw className="spin" /> Loading your collection…</div>
            ) : (
              <AnimatePresence mode="wait">
                <motion.div
                  key={view}
                  style={view === 'binder' ? { flex: 1, minHeight: 0 } : undefined}
                  initial={{ opacity: 0, y: 18, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, scale: 0.985 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                >
                  {view === 'home' && <HomeView />}
                  {view === 'search' && <SearchView />}
                  {view === 'collection' && <CollectionView />}
                  {view === 'binder' && <BinderView />}
                  {view === 'stats' && <StatsView />}
                  {view === 'settings' && <SettingsView />}
                </motion.div>
              </AnimatePresence>
            )}
          </div>
        </main>
      </div>
      <CardDetail />
      </Fragment>
      <Toasts />
    </MotionConfig>
  )
}
