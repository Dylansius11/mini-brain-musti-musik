import { useEffect, useState } from 'react'
import { useReducedMotion } from 'motion/react'

interface CountUpProps {
  from?: number
  to: number
  durationMs?: number
  format?: (value: number) => string
  className?: string
}

export function CountUp({
  from = 0,
  to,
  durationMs = 600,
  format = (v) => String(Math.round(v)),
  className,
}: CountUpProps) {
  const reduceMotion = useReducedMotion()
  const [value, setValue] = useState(reduceMotion ? to : from)

  useEffect(() => {
    if (reduceMotion) {
      setValue(to)
      return
    }
    let frame = 0
    const start = performance.now()
    const delta = to - from

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      // cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3)
      setValue(from + delta * eased)
      if (t < 1) {
        frame = requestAnimationFrame(tick)
      }
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [from, to, durationMs, reduceMotion])

  return <span className={className}>{format(value)}</span>
}
