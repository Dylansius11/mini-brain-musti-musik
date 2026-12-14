import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowUp, Trash2, ChevronDown, ChevronUp } from 'lucide-react'
import { api } from '../api/client'
import { RateLimitError, type AskResponse } from '../api/types'
import { STATIC_RULES, STATIC_SAMPLES } from '../data/staticCatalog'
import { AnswerCard } from '../components/tanya/AnswerCard'
import { DateControl } from '../components/tanya/DateControl'
import { RateLimitCard } from '../components/tanya/RateLimitCard'
import { RuleKeyboard } from '../components/tanya/RuleKeyboard'
import { StageReadout } from '../components/tanya/StageReadout'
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
  queuedQuestion?: { id: number; text: string } | null
  onQueuedConsumed?: () => void
}

export function TanyaScreen({
  asOf,
  today,
  onAsOfChange,
  resetSignal,
  queuedQuestion,
  onQueuedConsumed,
}: TanyaScreenProps) {
  const [input, setInput] = useState('')
  const [thread, setThread] = useState<ThreadItem[]>([])
  const [samplesExpanded, setSamplesExpanded] = useState(false)
  const [hoveredRuleId, setHoveredRuleId] = useState<string | null>(null)
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null)
  const reduceMotion = useReducedMotion()
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (resetSignal > 0) {
      setThread([])
      setSelectedRuleId(null)
    }
  }, [resetSignal])

  const samplesQuery = useQuery({
    queryKey: ['samples'],
    queryFn: () => api.getSamples(),
    staleTime: 300_000,
    retry: 0,
  })

  const rulesQuery = useQuery({
    queryKey: ['rules', asOf],
    queryFn: () => api.getRules(asOf),
    staleTime: 60_000,
    retry: 0,
  })

  // Always fall back to static catalog so Tanya is never empty when API is offline
  const questions =
    samplesQuery.data?.questions && samplesQuery.data.questions.length > 0
      ? samplesQuery.data.questions
      : STATIC_SAMPLES
  const rules =
    rulesQuery.data?.rules && rulesQuery.data.rules.length > 0
      ? rulesQuery.data.rules
      : STATIC_RULES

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
      const msg =
        err instanceof Error
          ? err.message
          : 'Server API belum aktif. Aktifkan mode contoh di kanan atas untuk mencoba.'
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
    setSelectedRuleId(null)
    setThread((prev) => [...prev, { id: itemId, question: trimmed, asOf }])
    askMutation.mutate({ itemId, question: trimmed, asOf })
  }

  // Handle questions picked from the Ctrl+K Command Palette
  useEffect(() => {
    if (queuedQuestion) {
      submitQuestion(queuedQuestion.text)
      onQueuedConsumed?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queuedQuestion?.id])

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

  const ruleQuestions = questions.filter((q) => q.id <= 15)
  const dataQuestions = questions.filter((q) => q.id > 15)
  const isEmpty = thread.length === 0

  // Latest resolved answer drives the Rule Keyboard honestly (reset while loading next answer)
  const latestItem = thread[thread.length - 1]
  const activeAnswer = askMutation.isPending
    ? null
    : (latestItem?.response?.answer ?? null)

  const inspectedRuleId = hoveredRuleId ?? selectedRuleId

  return (
    <div className="space-y-10">
      {/* Asymmetric 12-Column Hero */}
      {isEmpty ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-end">
          {/* Left 7 cols: Headline + Subtitle + Prompt Input */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-4">
              <h1 className="text-[clamp(2.4rem,4.5vw,3.75rem)] font-extrabold leading-[1.06] tracking-[-0.03em] text-text text-balance m-0">
                Tanya apa saja soal Musti{' '}
                <span className="text-amber">Musik.</span>
              </h1>
              <p className="text-base sm:text-[1.0625rem] leading-[1.6] text-text-dim m-0 max-w-[52ch]">
                Jawaban selalu menyebut sumbernya. Kalau tidak ada aturan atau data yang menjawab, sistem bilang tidak tahu.
              </p>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3 pt-2">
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

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <DateControl value={asOf} today={today} onChange={onAsOfChange} />
                <span className="text-xs text-text-faint hidden sm:inline">
                  Tekan{' '}
                  <kbd className="rounded border border-line-strong bg-bg-2 px-1.5 py-0.5 font-mono text-[11px] text-text-dim">
                    /
                  </kbd>{' '}
                  untuk mengetik atau{' '}
                  <kbd className="rounded border border-line-strong bg-bg-2 px-1.5 py-0.5 font-mono text-[11px] text-text-dim">
                    Ctrl K
                  </kbd>
                </span>
              </div>
            </form>
          </div>

          {/* Right 5 cols: Live Stage Readout */}
          <div className="lg:col-span-5">
            <StageReadout
              rules={rules}
              inspectedRuleId={inspectedRuleId}
              activeAnswer={activeAnswer}
              asOf={asOf}
            />
          </div>
        </section>
      ) : (
        /* Active conversation top bar + input */
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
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
                  onClick={() => {
                    setThread([])
                    setSelectedRuleId(null)
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  Bersihkan
                </Button>
              </div>
            </div>

            <form onSubmit={handleFormSubmit} className="relative flex items-center">
              <label htmlFor="ask-input" className="sr-only">
                Tulis pertanyaan lanjutan
              </label>
              <input
                id="ask-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tanya lagi soal aturan, murid, atau pembayaran..."
                autoComplete="off"
                className="h-12 w-full rounded-pill border border-line-strong bg-bg-2 pl-5 pr-14 text-sm sm:text-base text-text placeholder:text-text-faint transition-[border-color,box-shadow] duration-200 focus:border-amber focus:shadow-[0_0_0_3px_var(--amber-glow)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim() || askMutation.isPending}
                aria-label="Kirim pertanyaan"
                className="absolute right-1 inline-flex h-10 w-10 items-center justify-center rounded-pill bg-amber text-ink transition-[transform,background-color] duration-150 hover:bg-amber-hi active:scale-[0.95] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" strokeWidth={2.25} />
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 hidden lg:block">
            <StageReadout
              rules={rules}
              inspectedRuleId={inspectedRuleId}
              activeAnswer={activeAnswer}
              asOf={asOf}
            />
          </div>
        </section>
      )}

      {/* Signature 20-Key Rule Keyboard spanning full 12 columns */}
      <RuleKeyboard
        rules={rules}
        activeAnswer={activeAnswer}
        highlightedRuleId={inspectedRuleId}
        asOf={asOf}
        onHoverRule={setHoveredRuleId}
        onSelectRule={(ruleId) =>
          setSelectedRuleId((cur) => (cur === ruleId ? null : ruleId))
        }
        compact={!isEmpty}
      />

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
              <div key={item.id} className="space-y-4">
                <motion.div
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="flex justify-end"
                >
                  <div className="max-w-[88%] sm:max-w-[660px] rounded-[20px] rounded-br-[6px] border border-amber/30 bg-bg-2 px-5 py-3 text-[0.95rem] font-medium text-text">
                    {item.question}
                  </div>
                </motion.div>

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
                      className="max-w-[820px] rounded-[16px] border border-st-conflict/40 bg-st-conflict/10 px-5 py-4 text-sm text-st-conflict"
                    >
                      {item.error}
                    </div>
                  )}

                  {item.response && (
                    <AnswerCard
                      questionText={item.question}
                      response={item.response}
                      onReaskCandidate={(q) => submitQuestion(q)}
                      onFocusRuleKey={(id) => setSelectedRuleId(id)}
                    />
                  )}
                </div>
              </div>
            )
          })}
          <div ref={bottomRef} />
        </section>
      )}

      {/* 21 Sample Questions (always populated via static catalog fallback) */}
      {(isEmpty || samplesExpanded) && (
        <section aria-label="Contoh pertanyaan tim" className="space-y-6 pt-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
            <h2 className="text-lg font-bold tracking-tight text-text m-0">
              Pertanyaan tim
            </h2>
            <p className="text-xs sm:text-sm text-text-dim m-0">
              Pilih satu pertanyaan untuk langsung menguji jawaban beserta sumbernya.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Aturan (01-15) -> 8 cols */}
            <div className="lg:col-span-8 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-text-dim m-0">
                  Aturan perusahaan
                </h3>
                <span className="font-mono text-xs text-text-faint">01 - 15</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ruleQuestions.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    disabled={askMutation.isPending}
                    onClick={() => submitQuestion(q.text)}
                    className="group flex items-start gap-3 min-h-[48px] w-full rounded-[12px] border border-line bg-bg-1 px-3.5 py-2.5 text-left text-sm text-text transition-[transform,border-color,background-color] duration-150 hover:border-amber/45 hover:bg-bg-2 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                  >
                    <span className="font-mono text-xs font-bold text-text-faint group-hover:text-amber transition-colors shrink-0 pt-0.5 tabular-nums">
                      {String(q.id).padStart(2, '0')}
                    </span>
                    <span className="leading-snug">{q.text}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Data (16-21) -> 4 cols */}
            <div className="lg:col-span-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-amber m-0">
                  Data murid & bayar
                </h3>
                <span className="font-mono text-xs text-text-faint">16 - 21</span>
              </div>

              <div className="space-y-2">
                {dataQuestions.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    disabled={askMutation.isPending}
                    onClick={() => submitQuestion(q.text)}
                    className="group flex items-start gap-3 min-h-[48px] w-full rounded-[12px] border border-line bg-bg-1 px-3.5 py-2.5 text-left text-sm text-text transition-[transform,border-color,background-color] duration-150 hover:border-amber/45 hover:bg-bg-2 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                  >
                    <span className="font-mono text-xs font-bold text-amber/80 group-hover:text-amber transition-colors shrink-0 pt-0.5 tabular-nums">
                      {String(q.id).padStart(2, '0')}
                    </span>
                    <span className="leading-snug">{q.text}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
