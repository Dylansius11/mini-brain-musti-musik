import { useEffect, useState } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button, Card } from '../ui/Primitives'

interface RateLimitCardProps {
  retryAfterSeconds: number
  onRetry: () => void
}

export function RateLimitCard({ retryAfterSeconds, onRetry }: RateLimitCardProps) {
  const [remaining, setRemaining] = useState(Math.max(1, Math.ceil(retryAfterSeconds)))

  useEffect(() => {
    setRemaining(Math.max(1, Math.ceil(retryAfterSeconds)))
  }, [retryAfterSeconds])

  useEffect(() => {
    if (remaining <= 0) return
    const timer = window.setInterval(() => {
      setRemaining((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [remaining])

  return (
    <Card
      accent="conflict"
      role="alert"
      className="max-w-[760px] flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-[3px] border-l-st-conflict"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle
          className="w-5 h-5 text-st-conflict shrink-0 mt-0.5"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-bold text-text m-0 tabular-nums">
            {remaining > 0
              ? `Groq sedang penuh. Coba lagi dalam ${remaining} detik.`
              : 'Batas tunggu selesai. Silakan coba lagi sekarang.'}
          </p>
          <p className="mt-1 text-xs text-text-dim m-0">
            Batas token per menit di tier gratis sedang tercapai pada kedua kunci API.
          </p>
        </div>
      </div>

      <Button
        variant={remaining === 0 ? 'primary' : 'secondary'}
        size="sm"
        onClick={onRetry}
        className="shrink-0"
      >
        <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
        Coba lagi
      </Button>
    </Card>
  )
}
