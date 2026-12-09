import { useEffect, useRef } from 'react'

/** Stack of "close" handlers so the Android back button closes the topmost overlay first. */
const stack: { id: number; fn: () => void }[] = []
let seq = 0

export function useBackHandler(active: boolean, fn: () => void) {
  const ref = useRef(fn)
  useEffect(() => {
    ref.current = fn
  })
  useEffect(() => {
    if (!active) return
    const id = ++seq
    stack.push({ id, fn: () => ref.current() })
    return () => {
      const i = stack.findIndex((x) => x.id === id)
      if (i >= 0) stack.splice(i, 1)
    }
  }, [active])
}

/** Returns true if an overlay consumed the back press. */
export function popBack(): boolean {
  const top = stack[stack.length - 1]
  if (!top) return false
  top.fn()
  return true
}
