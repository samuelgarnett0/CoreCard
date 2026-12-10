import { useEffect, useRef } from 'react'
import { animate, motion, useMotionValue, useTransform } from 'framer-motion'

/** Rolls smoothly from the previous value to the new one. */
export function AnimatedNumber({ value, format, duration = 0.8 }: { value: number; format: (n: number) => string; duration?: number }) {
  const mv = useMotionValue(value)
  const text = useTransform(mv, (v) => format(v))
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      mv.set(0)
      const c = animate(mv, value, { duration: 1.2, ease: [0.16, 1, 0.3, 1] })
      return () => c.stop()
    }
    const c = animate(mv, value, { duration, ease: [0.16, 1, 0.3, 1] })
    return () => c.stop()
  }, [value, mv, duration])
  return <motion.span style={{ fontVariantNumeric: 'tabular-nums' }}>{text}</motion.span>
}
