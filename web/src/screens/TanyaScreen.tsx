import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowUp, Trash2, ChevronDown, ChevronUp } from 'lucide-react'
import { api } from '../api/client'
import { RateLimitError, type AskResponse } from '../api/types'
import { cn } from '../lib/format'
import { AnswerCard } from '../components/tanya/AnswerCard'
import { DateControl } from '../components/tanya/DateControl'
import { RateLimitCard } from '../components/tanya/RateLimitCard'
import { KeyboardLoader } from '../components/ui/KeyboardLoader'
import { Button } from '../components/ui/Primitives'

interface ThreadItem {
  id: string
  question: string
  asOf: string
  response?: AskResponse
  rateLimitSeconds?: number
  error?: string
}

interface TanyaScreenProps {
  asOf: string
  today: string
  onAsOfChange: (next: string) => void
  resetSignal: number
}

export function TanyaScreen({
  asOf,
  today,
  onAsOfChange,
  resetSignal,
}: TanyaScreenProps) {
  const [input, setInput] = useState('')
  const [thread, setThread] = useState<ThreadItem[]>([])
  const [samplesExpanded, setSamplesExpanded] = useState(false)
  const reduceMotion = useReducedMotion()
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (resetSignal > 0) {
      setThread([])
    }
  }, [resetSignal])

  const samplesQuery = useQuery({
    queryKey: ['samples'],
    queryFn: () => api.getSamples(),
    staleTime: 300_000,
  })

  const askMutation = useMutation({
    mutationFn: (vars: { itemId: string; question: string; asOf: string }) =>
      api.ask({ question: vars.question, as_of: vars.asOf }),
    onSuccess: (data, vars) => {
      setThread((prev) =>
        prev.map((item) =>
          item.id === vars.itemId
            ? { ...item, response: data, rateLimitSeconds: undefined, error: undefined }
            : item,
        ),
      )
    },
    onError: (err, vars) => {
      if (err instanceof RateLimitError) {
        setThread((prev) =>
          prev.map((item) =>
            item.id === vars.itemId
              ? { ...item, rateLimitSeconds: err.retryAfterSeconds, error: undefined }
              : item,
          ),
        )
        return
      }
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat meminta jawaban.'
      setThread((prev) =>
        prev.map((item) =>
          item.id === vars.itemId ? { ...item, error: msg } : item,
        ),
      )
    },
  })

  const submitQuestion = (questionText: string) => {
    const trimmed = questionText.trim()
    if (!trimmed || askMutation.isPending) return
    const itemId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setInput('')
    setSamplesExpanded(false)
    setThread((prev) => [...prev, { id: itemId, question: trimmed, asOf }])
    askMutation.mutate({ itemId, question: trimmed, asOf })
  }

  const handleRetryItem = (item: ThreadItem) => {
    if (askMutation.isPending) return
    setThread((prev) =>
      prev.map((entry) =>
        entry.id === item.id
          ? { ...entry, rateLimitSeconds: undefined, error: undefined, response: undefined }
          : entry,
      ),
    )
    askMutation.mutate({ itemId: item.id, question: item.question, asOf: item.asOf })
  }

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault()
    submitQuestion(input)
  }

  useEffect(() => {
    if (thread.length > 0) {
      bottomRef.current?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'end',
      })
    }
  }, [thread.length, askMutation.isPending, reduceMotion])

  const questions = samplesQuery.data?.questions ?? []
  const ruleQuestions = questions.filter((q) => q.id <= 15)
  const dataQuestions = questions.filter((q) => q.id > 15)
  const isEmpty = thread.length === 0

  return (
    <div className="space-y-8">
      {/* Hero / Header Section */}
      <section
        className={cn(
          'relative rounded-card',
          isEmpty ? 'staff-backdrop pt-4 pb-2 sm:pt-8' : 'pt-1',
        )}
      >
        {isEmpty ? (
          <div className="max-w-[780px] space-y-3 mb-7">
            <h1 className="text-[clamp(2.25rem,5.4vw,4rem)] font-extrabold leading-[1.08] tracking-[-0.02em] text-text m-0">
              Tanya apa saja soal Musti{' '}
              <span className="text-amber">Musik.</span>
            </h1>
            <p className="text-base sm:text-lg text-text-dim m-0 max-w-[600px]">
              Jawaban selalu menyebut sumbernya. Kalau tidak ada, saya bilang tidak tahu.
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-extrabold tracking-tight text-text m-0">
                Tanya Otak Mini
              </h1>
              <DateControl value={asOf} today={today} onChange={onAsOfChange} />
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSamplesExpanded((v) => !v)}
              >
                21 pertanyaan tim
                {samplesExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.75} />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} />
                )}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setThread([])}
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                Bersihkan
              </Button>
            </div>
          </div>
        )}

        {/* Input Form + Date Control (empty state placement) */}
        <form
          onSubmit={handleFormSubmit}
          className="max-w-[780px] space-y-3"
        >
          <div className="relative flex items-center">
            <label htmlFor="ask-input" className="sr-only">
              Tulis pertanyaan untuk Otak Mini
            </label>
            <input
              id="ask-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Contoh: Free trial berapa menit?"
              autoComplete="off"
              className="h-14 w-full rounded-pill border border-line-strong bg-bg-2 pl-5 pr-16 text-sm sm:text-base text-text placeholder:text-text-faint transition-[border-color,box-shadow] duration-200 focus:border-amber focus:shadow-[0_0_0_3px_var(--amber-glow)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || askMutation.isPending}
              aria-label="Kirim pertanyaan"
              className="absolute right-1.5 inline-flex h-11 w-11 items-center justify-center rounded-pill bg-amber text-ink transition-[transform,background-color] duration-150 hover:bg-amber-hi active:scale-[0.95] active:bg-amber-lo disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <ArrowUp className="w-5 h-5" strokeWidth={2.25} />
            </button>
          </div>

          {isEmpty && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <DateControl value={asOf} today={today} onChange={onAsOfChange} />
              <span className="text-xs text-text-faint hidden sm:inline">
                Tekan <kbd className="rounded border border-line-strong bg-bg-2 px-1.5 py-0.5 font-mono text-[11px] text-text-dim">/</kbd> untuk langsung mengetik
              </span>
            </div>
          )}
        </form>
      </section>

      {/* Conversation Thread */}
      {!isEmpty && (
        <section
          aria-label="Percakapan"
          aria-live="polite"
          className="space-y-6"
        >
          {thread.map((item) => {
            const isLoading =
              !item.response && !item.error && item.rateLimitSeconds === undefined
            return (
              <div key={item.id} className="space-y-3.5">
                {/* Right-aligned User Pill */}
                <motion.div
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="flex justify-end"
                >
                  <div className="max-w-[85%] sm:max-w-[640px] rounded-[22px] rounded-br-[6px] border border-amber/30 bg-bg-2 px-5 py-3 text-[0.95rem] font-medium text-text">
                    {item.question}
                  </div>
                </motion.div>

                {/* Left-aligned Answer / Loader / Error */}
                <div className="flex justify-start">
                  {isLoading && <KeyboardLoader />}

                  {item.rateLimitSeconds !== undefined && (
                    <RateLimitCard
                      retryAfterSeconds={item.rateLimitSeconds}
                      onRetry={() => handleRetryItem(item)}
                    />
                  )}

                  {item.error && (
                    <div
                      role="alert"
                      className="max-w-[760px] rounded-card border border-st-conflict/40 bg-st-conflict/10 px-5 py-4 text-sm text-st-conflict"
                    >
                      {item.error}
                    </div>
                  )}

                  {item.response && <AnswerCard response={item.response} />}
                </div>
              </div>
            )
          })}
          <div ref={bottomRef} />
        </section>
      )}

      {/* 21 Sample Questions */}
      {(isEmpty || samplesExpanded) && (
        <section aria-label="Contoh pertanyaan tim" className="space-y-6 pt-2">
          {isEmpty && (
            <p className="text-sm text-text-dim m-0">
              Pilih satu pertanyaan tim atau tulis sendiri.
            </p>
          )}

          {samplesQuery.isLoading ? (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-12 rounded-pill bg-bg-1 border border-line animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Group 1: Aturan (1-15) */}
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim m-0">
                    Aturan
                  </h2>
                  <span className="font-mono text-[11px] text-text-faint">
                    01 - 15
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ruleQuestions.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      disabled={askMutation.isPending}
                      onClick={() => submitQuestion(q.text)}
                      className="group inline-flex items-center gap-2.5 min-h-[44px] max-w-full rounded-pill border border-line bg-bg-1 px-4 py-2 text-left text-sm text-text transition-[transform,border-color,background-color] duration-150 hover:border-amber/45 hover:bg-bg-2 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                    >
                      <span className="font-mono text-[11px] font-bold text-text-faint group-hover:text-amber transition-colors shrink-0 tabular-nums">
                        {String(q.id).padStart(2, '0')}
                      </span>
                      <span className="leading-snug">{q.text}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Group 2: Data (16-21) */}
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim m-0">
                    Data
                  </h2>
                  <span className="font-mono text-[11px] text-text-faint">
                    16 - 21
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {dataQuestions.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      disabled={askMutation.isPending}
                      onClick={() => submitQuestion(q.text)}
                      className="group inline-flex items-center gap-2.5 min-h-[44px] max-w-full rounded-pill border border-line bg-bg-1 px-4 py-2 text-left text-sm text-text transition-[transform,border-color,background-color] duration-150 hover:border-amber/45 hover:bg-bg-2 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                    >
                      <span className="font-mono text-[11px] font-bold text-amber/80 group-hover:text-amber transition-colors shrink-0 tabular-nums">
                        {String(q.id).padStart(2, '0')}
                      </span>
                      <span className="leading-snug">{q.text}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
