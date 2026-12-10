import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { Download, ExternalLink, Eye, EyeOff, RotateCcw, Upload } from 'lucide-react'
import type { Settings } from '../types'
import { DEFAULT_SETTINGS, useStore } from '../store'
import { toast } from '../components/Toasts'
import { money, openExternal, tap, timeAgo } from '../lib/util'
import { CURRENCIES } from '../lib/fx'

const PRESETS: { name: string; p: Partial<Settings> }[] = [
  { name: 'Crystal', p: { blur: 10, opacity: 0.06, saturation: 180, border: 0.4, frost: false, tint: '#ffffff' } },
  { name: 'Frosted', p: { blur: 28, opacity: 0.16, saturation: 150, border: 0.3, frost: true, tint: '#ffffff' } },
  { name: 'Smoked', p: { blur: 24, opacity: 0.35, saturation: 120, border: 0.16, frost: true, tint: '#0b0d1f' } },
  { name: 'Aurora', p: { blur: 18, opacity: 0.12, saturation: 200, border: 0.32, frost: false, tint: '#b6c8ff' } },
  { name: 'Milk', p: { blur: 36, opacity: 0.3, saturation: 110, border: 0.35, frost: true, tint: '#e9ecff' } },
]
const TINTS = ['#ffffff', '#b6c8ff', '#ffc4e1', '#bff5e4', '#ffe2b3', '#0b0d1f']
const ACCENTS = ['#7c9cff', '#a46cff', '#ff6b9a', '#36e0c8', '#ffb347', '#4ade9b', '#ff5f5f']

function Slider({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt: (v: number) => string }) {
  const fill = ((value - min) / (max - min)) * 100
  return (
    <div className="slider-row">
      <label>{label}</label>
      <output>{fmt(value)}</output>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ['--fill' as string]: `${fill}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
      />
    </div>
  )
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button className="toggle" role="switch" aria-checked={on} aria-label={label} onClick={() => { tap(); onChange(!on) }}>
      <motion.i layout transition={{ type: 'spring', stiffness: 600, damping: 32 }} style={{ left: on ? 23 : 3 }} />
    </button>
  )
}

function Swatches({ colors, value, onChange }: { colors: string[]; value: string; onChange: (c: string) => void }) {
  return (
    <div className="swatches">
      {colors.map((c) => (
        <motion.button key={c} className="swatch" style={{ background: c }} aria-pressed={value.toLowerCase() === c} aria-label={c} whileTap={{ scale: 0.85 }} onClick={() => onChange(c)} />
      ))}
      <span className="swatch" style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }} aria-pressed={!colors.includes(value.toLowerCase())}>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Custom colour" />
      </span>
    </div>
  )
}

export function SettingsView() {
  const s = useStore((x) => x.settings)
  const update = useStore((x) => x.updateSettings)
  const fx = useStore((x) => x.fx)
  const refreshFx = useStore((x) => x.refreshFx)
  const reset = useStore((x) => x.resetSettings)
  const exportData = useStore((x) => x.exportData)
  const importData = useStore((x) => x.importData)
  const [showSecret, setShowSecret] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const doExport = async () => {
    const json = await exportData()
    const name = `corecard-backup-${new Date().toISOString().slice(0, 10)}.json`
    try {
      if (Capacitor.isNativePlatform()) {
        const w = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 })
        await Share.share({ title: 'CoreCard backup', files: [w.uri], dialogTitle: 'Save or send your backup' })
      } else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
        a.download = name
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 2000)
      }
    } catch (e) {
      if (!/cancel/i.test((e as Error).message)) toast(`Export failed: ${(e as Error).message}`, 'err')
    }
  }

  const doImport = async (f?: File) => {
    if (!f) return
    if (!window.confirm('Restore this backup? It replaces your current collection, decks and binders.')) return
    try {
      await importData(await f.text())
      toast('Backup restored')
    } catch (e) {
      toast((e as Error).message || 'Could not read that file', 'err')
    }
  }

  return (
    <div className="settings-grid">
      <motion.div className="glass panel" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <div className="section-head"><h2>Glass</h2>
          <button className="btn sm" onClick={() => { reset(); toast('Look reset', 'info') }}><RotateCcw size={14} /> Reset</button>
        </div>
        <div className="chips" style={{ marginBottom: 14, flexWrap: 'wrap' }}>
          {PRESETS.map((p) => (
            <motion.button key={p.name} className="chip" whileTap={{ scale: 0.92 }} onClick={() => { tap(); update(p.p) }}>
              <span>{p.name}</span>
            </motion.button>
          ))}
        </div>
        <div className="setting-line">
          <div className="txt"><b>Frosted texture</b><small>Fine grain over glass surfaces</small></div>
          <Toggle label="Frosted texture" on={s.frost} onChange={(frost) => update({ frost })} />
        </div>
        <Slider label="Frost (blur)" value={s.blur} min={0} max={48} step={1} onChange={(blur) => update({ blur })} fmt={(v) => `${v}px`} />
        <Slider label="Glass opacity" value={s.opacity} min={0} max={0.6} step={0.01} onChange={(opacity) => update({ opacity })} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Colour vibrance" value={s.saturation} min={100} max={240} step={5} onChange={(saturation) => update({ saturation })} fmt={(v) => `${v}%`} />
        <Slider label="Edge highlight" value={s.border} min={0} max={0.7} step={0.01} onChange={(border) => update({ border })} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Corner roundness" value={s.radius} min={6} max={34} step={1} onChange={(radius) => update({ radius })} fmt={(v) => `${v}px`} />
        <div className="field" style={{ marginBottom: 14 }}>Glass tint<Swatches colors={TINTS} value={s.tint} onChange={(tint) => update({ tint })} /></div>
        <div className="field">Accent<Swatches colors={ACCENTS} value={s.accent} onChange={(accent) => update({ accent })} /></div>
      </motion.div>

      <motion.div className="glass panel" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
        <div className="section-head"><h2>Motion & prices</h2></div>
        <div className="setting-line">
          <div className="txt"><b>Floating light orbs</b><small>Animated colour behind the glass</small></div>
          <Toggle label="Floating light orbs" on={s.orbs} onChange={(orbs) => update({ orbs })} />
        </div>
        <div className="setting-line">
          <div className="txt"><b>Reduce motion</b><small>Calmer animations, static ticker</small></div>
          <Toggle label="Reduce motion" on={s.motion === 'reduced'} onChange={(r) => update({ motion: r ? 'reduced' : 'full' })} />
        </div>
        <Slider label="Ticker speed" value={130 - s.tickerSpeed} min={10} max={115} step={1} onChange={(v) => update({ tickerSpeed: 130 - v })} fmt={() => `${s.tickerSpeed}s loop`} />
        <label className="field" style={{ marginBottom: 6 }}>
          Currency
          <select className="input" value={s.currency} onChange={(e) => { tap(); update({ currency: e.target.value }); toast(`Prices now shown in ${e.target.value}`) }}>
            {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.label}</option>)}
          </select>
        </label>
        <div className="row" style={{ fontSize: 12, marginBottom: 12, gap: 8 }}>
          <span className="faint grow">
            {s.currency === 'USD' ? 'Market prices are quoted in USD.' : <>$1 = {money(1)} · </>}
            {s.currency !== 'USD' && (fx.live ? `ECB rate, updated ${timeAgo(fx.updatedAt)}` : 'approximate rate (offline)')}
          </span>
          <button className="btn sm" onClick={() => { tap(); refreshFx(true).then(() => toast(useStore.getState().fx.live ? 'Exchange rates updated' : 'Could not reach the rates service')) }}>Update rates</button>
        </div>
        <label className="field" style={{ marginBottom: 6 }}>
          Auto-refresh prices
          <select className="input" value={s.autoRefreshMin} onChange={(e) => update({ autoRefreshMin: Number(e.target.value) })}>
            <option value={0}>Off</option>
            <option value={15}>Every 15 minutes</option>
            <option value={30}>Every 30 minutes</option>
            <option value={60}>Every hour</option>
            <option value={360}>Every 6 hours</option>
          </select>
        </label>
        <p className="faint" style={{ fontSize: 12, margin: '6px 0 0' }}>
          Market data comes from TCGplayer and Cardmarket via the Pokémon TCG API, Scryfall, YGOPRODeck and Lorcast. Those feeds update roughly daily, so the ticker shows the newest figures available. USD and EUR prices are converted to your currency with European Central Bank reference rates; retailer prices are also shown in their original currency.
        </p>
      </motion.div>

      <motion.div className="glass panel" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <div className="section-head"><h2>eBay</h2></div>
        <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
          Every card has an “eBay sold prices” button that opens eBay's completed sales. To also pull live eBay listing prices into the app, add a free key set from the eBay Developers Program (Production “App ID” and “Cert ID”). eBay only gives sold-price data to approved partners, so in-app eBay figures are current listings. Keys stay on this device.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label className="field">App ID (Client ID)<input className="input" value={s.ebayClientId} onChange={(e) => update({ ebayClientId: e.target.value.trim() })} autoComplete="off" spellCheck={false} /></label>
          <label className="field">
            Cert ID (Client Secret)
            <div className="row">
              <input className="input grow" type={showSecret ? 'text' : 'password'} value={s.ebayClientSecret} onChange={(e) => update({ ebayClientSecret: e.target.value.trim() })} autoComplete="off" spellCheck={false} />
              <button className="btn icon" onClick={() => setShowSecret((v) => !v)} aria-label={showSecret ? 'Hide' : 'Show'}>{showSecret ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
          </label>
          <label className="field">
            Marketplace
            <select className="input" value={s.ebayMarketplace} onChange={(e) => update({ ebayMarketplace: e.target.value })}>
              <option value="EBAY_US">eBay US</option>
              <option value="EBAY_GB">eBay UK</option>
              <option value="EBAY_CA">eBay Canada</option>
              <option value="EBAY_AU">eBay Australia</option>
              <option value="EBAY_DE">eBay Germany</option>
            </select>
          </label>
          <button className="btn" onClick={() => openExternal('https://developer.ebay.com/my/keys')}>Get eBay keys <ExternalLink size={14} /></button>
        </div>
      </motion.div>

      <motion.div className="glass panel" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
        <div className="section-head"><h2>Your data</h2></div>
        <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Everything is stored on this device. Back it up to move it to another phone or tablet.</p>
        <div className="row wrap">
          <button className="btn" onClick={doExport}><Download size={16} /> Export backup</button>
          <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={16} /> Restore backup</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { doImport(e.target.files?.[0]); e.target.value = '' }} />
        <p className="faint" style={{ fontSize: 12, marginTop: 14, marginBottom: 0 }}>
          Restoring replaces your current collection, decks and binders. Backups never include your eBay keys.
          Defaults: blur {DEFAULT_SETTINGS.blur}px, opacity {Math.round(DEFAULT_SETTINGS.opacity * 100)}%.
        </p>
      </motion.div>
    </div>
  )
}
