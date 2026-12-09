import { memo, useState } from 'react'
import { motion } from 'framer-motion'
import type { CollectionCard } from '../types'
import { money, pct } from '../lib/util'
import { brandHex } from '../lib/brand'
import { priceChange, unitValue } from '../store'

interface Props {
  card: CollectionCard
  onOpen: (id: string) => void
  index?: number
}

export const CardTile = memo(function CardTile({ card, onOpen, index = 0 }: Props) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const change = priceChange(card)
  const v = unitValue(card)
  return (
    <motion.button
      layout="position"
      className="tile glass-lite"
      style={{ textAlign: 'left', border: undefined, font: 'inherit', color: 'inherit' }}
      initial={{ opacity: 0, y: 24, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 260, damping: 24, delay: Math.min(index, 14) * 0.03 }}
      whileHover={{ y: -6, rotateX: 4, rotateY: -4 }}
      whileTap={{ scale: 0.95 }}
      onClick={() => onOpen(card.id)}
    >
      <span className="brand-badge" style={{ background: brandHex(card.brand), color: brandHex(card.brand) }} />
      {card.quantity > 1 && <span className="qty-badge">×{card.quantity}</span>}
      <div className={`tile-art ${loaded || failed ? '' : 'skeleton'}`}>
        {!failed && card.imageSmall ? (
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
          <b>{money(v)}</b>
          {change != null && Math.abs(change) >= 0.05 && (
            <small className={change > 0 ? 'up' : 'down'}>{pct(change)}</small>
          )}
        </div>
      </div>
    </motion.button>
  )
})
