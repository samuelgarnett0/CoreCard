import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, PenLine, Search, SearchX } from 'lucide-react'
import type { CatalogCard } from '../types'
import { GAMES, priceFor, searchCards, type Game } from '../lib/apis'
import { AddCardSheet } from '../components/AddCardSheet'
import { ManualCardSheet } from '../components/ManualCardSheet'
import { money, tap } from '../lib/util'

const HINTS: Record<Game, string> = {
  pokemon: 'Search Pokémon cards — e.g. Charizard',
  mtg: 'Search Magic cards — e.g. Black Lotus or set:mh3',
  yugioh: 'Search Yu-Gi-Oh! cards — e.g. Dark Magician',
  lorcana: 'Search Lorcana cards — e.g. Elsa',
}

export function SearchView() {
  const [game, setGame] = useState<Game>('pokemon')
  const [q, setQ] = useState('')
  const [results, setResults] = useState<CatalogCard[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searched, setSearched] = useState(false)
  const [selected, setSelected] = useState<CatalogCard | null>(null)
  const [manual, setManual] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const ctl = useRef<AbortController | null>(null)

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) {
      ctl.current?.abort()
      setResults([])
      setLoading(false)
      setError(null)
      setSearched(false)
      return
    }
    const t = setTimeout(async () => {
      ctl.current?.abort()
      const c = new AbortController()
      ctl.current = c
      setLoading(true)
      setError(null)
      try {
        const r = await searchCards(game, term, c.signal)
        if (!c.signal.aborted) {
          setResults(r)
          setSearched(true)
        }
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          setError((e as Error).message)
          setResults([])
        }
      } finally {
        if (!c.signal.aborted) setLoading(false)
      }
    }, 450)
    return () => clearTimeout(t)
  }, [q, game, attempt])

  return (
    <div>
      <div className="chips" role="tablist" aria-label="Card game">
        {GAMES.map((g) => (
          <button
            key={g.id}
            className="chip"
            role="tab"
            aria-pressed={game === g.id}
            aria-selected={game === g.id}
            onClick={() => { tap(); setGame(g.id) }}
          >
            {game === g.id && <motion.span layoutId="game-chip" className="chip-bg" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}
            <span className="dot" style={{ background: g.color }} />
            <span>{g.label}</span>
          </button>
        ))}
        <button className="chip" onClick={() => { tap(); setManual(true) }}>
          <PenLine size={14} />
          <span>Sports & other brands</span>
        </button>
      </div>

      <div className="glass row" style={{ marginTop: 12, padding: '4px 6px 4px 16px', borderRadius: 18 }}>
        <Search size={18} className="muted" />
        <input
          className="input"
          style={{ background: 'transparent', border: 0, boxShadow: 'none' }}
          placeholder={HINTS[game]}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          enterKeyHint="search"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="Search cards"
        />
        {loading && <Loader2 size={18} className="spin muted" style={{ marginRight: 10 }} />}
      </div>

      <div className="section">
        {error && (
          <div className="glass panel row wrap">
            <span className="grow" style={{ color: '#ffb3c0' }}>{error}</span>
            <button className="btn sm" onClick={() => setAttempt((a) => a + 1)}>Retry</button>
          </div>
        )}
        {!error && searched && !loading && results.length === 0 && (
          <div className="empty">
            <SearchX size={40} />
            <div>No cards found for “{q.trim()}”.</div>
            <button className="btn" style={{ marginTop: 14 }} onClick={() => setManual(true)}>
              <PenLine size={16} /> Add it manually
            </button>
          </div>
        )}
        {!searched && !loading && !error && (
          <div className="empty">
            <Search size={40} />
            <div>Search live catalogues with up-to-date images and market prices.</div>
            <div className="faint" style={{ fontSize: 13, marginTop: 6 }}>
              Pokémon via pokemontcg.io · Magic via Scryfall · Yu-Gi-Oh! via YGOPRODeck · Lorcana via Lorcast
            </div>
          </div>
        )}
        <div className="card-grid">
          <AnimatePresence mode="popLayout">
            {results.map((c, i) => (
              <ResultTile key={`${c.source}-${c.sourceId}`} card={c} index={i} onPick={() => { tap(); setSelected(c) }} />
            ))}
          </AnimatePresence>
        </div>
      </div>

      <AddCardSheet card={selected} onClose={() => setSelected(null)} />
      <ManualCardSheet open={manual} onClose={() => setManual(false)} />
    </div>
  )
}

function ResultTile({ card, index, onPick }: { card: CatalogCard; index: number; onPick: () => void }) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const p = priceFor(card).market
  return (
    <motion.button
      layout
      className="tile glass-lite"
      style={{ textAlign: 'left', font: 'inherit', color: 'inherit' }}
      initial={{ opacity: 0, y: 26, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', stiffness: 260, damping: 24, delay: Math.min(index, 18) * 0.025 }}
      whileHover={{ y: -6 }}
      whileTap={{ scale: 0.95 }}
      onClick={onPick}
    >
      <div className={`tile-art ${loaded || failed ? '' : 'skeleton'}`}>
        {!failed ? (
          <img
            src={card.imageSmall}
            alt={card.name}
            loading="lazy"
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            style={{ opacity: loaded ? 1 : 0, transition: 'opacity .35s' }}
          />
        ) : (
          <div className="placeholder-art">{card.name}</div>
        )}
        <div className="tile-shine" />
      </div>
      <div className="tile-meta">
        <div className="tile-name ellipsis">{card.name}</div>
        <div className="tile-sub ellipsis">
          {card.setName}
          {card.number ? ` · ${card.number}` : ''}
        </div>
        <div className="tile-price">
          <b>{money(p)}</b>
          {card.variants.length > 1 && <small className="faint">{card.variants.length} {card.source === 'yugioh' ? 'prints' : 'finishes'}</small>}
        </div>
      </div>
    </motion.button>
  )
}
