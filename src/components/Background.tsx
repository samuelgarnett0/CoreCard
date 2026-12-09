import { motion } from 'framer-motion'
import { useStore } from '../store'

const ORBS = [
  { size: 46, x: ['-10vw', '20vw', '-5vw'], y: ['-10vh', '15vh', '-10vh'], c: 'var(--accent)', d: 26 },
  { size: 38, x: ['70vw', '45vw', '70vw'], y: ['60vh', '30vh', '60vh'], c: '#ff5fa2', d: 32 },
  { size: 34, x: ['55vw', '80vw', '55vw'], y: ['-5vh', '20vh', '-5vh'], c: '#36e0c8', d: 28 },
  { size: 30, x: ['5vw', '25vw', '5vw'], y: ['70vh', '50vh', '70vh'], c: '#ffb347', d: 36 },
]

export function Background() {
  const orbs = useStore((s) => s.settings.orbs)
  const reduced = useStore((s) => s.settings.motion === 'reduced')
  return (
    <div className="bg" aria-hidden>
      {orbs &&
        ORBS.map((o, i) => (
          <motion.div
            key={i}
            className="orb"
            style={{ left: 0, top: 0, width: `${o.size}vmax`, height: `${o.size}vmax`, background: o.c }}
            initial={{ x: o.x[0], y: o.y[0] }}
            animate={reduced ? undefined : { x: o.x, y: o.y, scale: [1, 1.12, 1] }}
            transition={{ duration: o.d, repeat: Infinity, ease: 'easeInOut' }}
          />
        ))}
      <div className="bg-grain" />
    </div>
  )
}
