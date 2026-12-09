import { create } from 'zustand'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'

type Kind = 'ok' | 'err' | 'info'
interface T { id: number; text: string; kind: Kind }
const useToasts = create<{ list: T[] }>(() => ({ list: [] }))
let n = 0

export function toast(text: string, kind: Kind = 'ok') {
  const id = ++n
  useToasts.setState((s) => ({ list: [...s.list.slice(-2), { id, text, kind }] }))
  setTimeout(() => useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) })), kind === 'err' ? 5000 : 2600)
}

export function Toasts() {
  const list = useToasts((s) => s.list)
  return (
    <div className="toasts" aria-live="polite">
      <AnimatePresence>
        {list.map((t) => (
          <motion.div
            key={t.id}
            layout
            className="toast glass"
            initial={{ opacity: 0, y: 30, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          >
            {t.kind === 'ok' ? <CheckCircle2 size={18} className="up" /> : t.kind === 'err' ? <AlertTriangle size={18} className="down" /> : <Info size={18} />}
            <span>{t.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
