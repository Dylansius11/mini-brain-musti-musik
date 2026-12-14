import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ShieldCheck, Code2, Lock } from 'lucide-react'
import { api } from '../api/client'
import type { NameMatchCandidate } from '../api/types'
import { cn } from '../lib/format'
import { Card } from '../components/ui/Primitives'
import { CountUp } from '../components/ui/CountUp'
import { StudentsSection } from '../components/data/StudentsSection'
import { StudentComparePanel } from '../components/data/StudentComparePanel'
import { NameMatcherBox } from '../components/data/NameMatcherBox'
import { PaymentsSection } from '../components/data/PaymentsSection'
import { CleaningReport } from '../components/data/CleaningReport'

export function DataScreen() {
  const [subView, setSubView] = useState<'siswa' | 'pembayaran'>('siswa')
  const [leftCompareId, setLeftCompareId] = useState('M03')
  const [rightCompareId, setRightCompareId] = useState('M17')
  const [activeQuery, setActiveQuery] = useState('')
  const [matcherScores, setMatcherScores] = useState<Record<string, NameMatchCandidate>>({})

  const studentsQuery = useQuery({
    queryKey: ['students'],
    queryFn: () => api.getStudents(),
    staleTime: 60_000,
    retry: 0,
  })

  const paymentsQuery = useQuery({
    queryKey: ['payments'],
    queryFn: () => api.getPayments(),
    staleTime: 60_000,
    retry: 0,
  })

  const students = studentsQuery.data?.rows ?? []
  const flagsSummary = studentsQuery.data?.flags_summary ?? {}
  const payments = paymentsQuery.data?.rows ?? []

  const totalStudents = students.length || 22
  const uniqueTeachers = new Set(students.map((s) => s.teacher_id)).size || 3
  const rinaSpellings =
    new Set(
      students
        .filter((s) => s.teacher_id === 'T-RINA')
        .map((s) => s.raw.teacher),
    ).size || 5
  const duplicatePairs = Math.max(
    1,
    Math.floor((flagsSummary.duplicate_name ?? 2) / 2),
  )
  const qualityFindingKinds = Object.keys(flagsSummary).length || 4

  const handlePickCompare = (studentId: string) => {
    if (studentId === leftCompareId || studentId === rightCompareId) return
    setLeftCompareId(rightCompareId)
    setRightCompareId(studentId)
    document.getElementById('compare-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  const handleComparePair = (l: string, r: string) => {
    setSubView('siswa')
    setLeftCompareId(l)
    setRightCompareId(r)
    window.setTimeout(() => {
      document.getElementById('compare-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 60)
  }

  return (
    <div className="space-y-8">
      {/* Header + Segmented Switch (Siswa | Pembayaran) */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-[680px]">
          <h1 className="text-[2rem] font-extrabold tracking-[-0.025em] text-text m-0 leading-tight">
            Data dibersihkan dulu, baru dibaca AI.
          </h1>
          <p className="mt-2 text-sm sm:text-base text-text-dim m-0">
            Format nomor, ejaan guru, dan tanggal dari spreadsheet dirapikan dengan kode deterministik agar hitungan dan pencocokan selalu konsisten.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Pilih tabel data"
          className="inline-flex rounded-pill border border-line-strong bg-bg-1 p-1 self-start shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'siswa'}
            onClick={() => setSubView('siswa')}
            className={cn(
              'min-h-[40px] px-5 rounded-pill text-xs font-bold transition-colors cursor-pointer',
              subView === 'siswa' ? 'bg-amber text-ink' : 'text-text-dim hover:text-text',
            )}
          >
            Siswa ({totalStudents})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'pembayaran'}
            onClick={() => setSubView('pembayaran')}
            className={cn(
              'min-h-[40px] px-5 rounded-pill text-xs font-bold transition-colors cursor-pointer',
              subView === 'pembayaran' ? 'bg-amber text-ink' : 'text-text-dim hover:text-text',
            )}
          >
            Pembayaran ({payments.length || 5})
          </button>
        </div>
      </section>

      {/* Hairline-divided Metric Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-line rounded-[16px] border border-line bg-bg-1">
        <div className="p-4 sm:px-5">
          <div className="font-mono text-2xl font-extrabold text-text tabular-nums">
            <CountUp from={0} to={totalStudents} />
          </div>
          <p className="mt-0.5 text-xs font-medium text-text-dim m-0">murid tercatat</p>
        </div>
        <div className="p-4 sm:px-5">
          <div className="font-mono text-2xl font-extrabold text-amber tabular-nums">
            <CountUp from={0} to={uniqueTeachers} />
          </div>
          <p className="mt-0.5 text-xs font-medium text-text-dim m-0">
            guru dari {rinaSpellings} ejaan Kak Rina
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <div className="font-mono text-2xl font-extrabold text-st-ambiguous tabular-nums">
            <CountUp from={0} to={duplicatePairs} />
          </div>
          <p className="mt-0.5 text-xs font-medium text-text-dim m-0">
            nama kembar (Budi Santoso)
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <div className="font-mono text-2xl font-extrabold text-st-conflict tabular-nums">
            <CountUp from={0} to={qualityFindingKinds} />
          </div>
          <p className="mt-0.5 text-xs font-medium text-text-dim m-0">
            jenis temuan kualitas
          </p>
        </div>
      </div>

      {/* Main Content View */}
      {subView === 'siswa' ? (
        <div className="space-y-8">
          {/* Interactive Compare Tray + Live Debounced Matcher side-by-side on wide screens */}
          <div id="compare-panel" className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-6 min-w-0">
              {students.length > 0 && (
                <StudentComparePanel
                  students={students}
                  leftId={leftCompareId}
                  rightId={rightCompareId}
                  onChangeLeft={setLeftCompareId}
                  onChangeRight={setRightCompareId}
                  onSwap={() => {
                    setLeftCompareId(rightCompareId)
                    setRightCompareId(leftCompareId)
                  }}
                  activeQuery={activeQuery}
                  matcherScores={matcherScores}
                />
              )}
            </div>

            <div className="xl:col-span-6 min-w-0 space-y-6">
              <NameMatcherBox
                onComparePair={handleComparePair}
                onQueryResult={(q, scores) => {
                  setActiveQuery(q)
                  setMatcherScores(scores)
                }}
              />
              {students.length > 0 && <CleaningReport rows={students} />}
            </div>
          </div>

          {/* RAW | CLEAN Students Table */}
          {studentsQuery.isLoading ? (
            <div className="h-64 rounded-[16px] border border-line bg-bg-1 animate-pulse" />
          ) : (
            <StudentsSection
              rows={students}
              compareIds={[leftCompareId, rightCompareId]}
              onPickCompare={handlePickCompare}
            />
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {paymentsQuery.isLoading ? (
            <div className="h-56 rounded-[16px] border border-line bg-bg-1 animate-pulse" />
          ) : (
            <PaymentsSection
              rows={payments}
              onCompareCherryTrio={() => handleComparePair('M08', 'M21')}
            />
          )}
        </div>
      )}

      {/* Compact 3-point Explainer Bar */}
      <Card className="p-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="flex items-start gap-3">
            <Code2 className="w-4 h-4 text-amber shrink-0 mt-1" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-text m-0">Kode bersihkan data dulu</h3>
              <p className="mt-1 text-xs text-text-dim m-0 leading-relaxed">
                Ejaan guru, status, dan format tanggal disamakan lewat kode biasa agar setiap hitungan konsisten.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-amber shrink-0 mt-1" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-text m-0">Model tidak terima tabel mentah</h3>
              <p className="mt-1 text-xs text-text-dim m-0 leading-relaxed">
                Model hanya memanggil alat pencarian sempit sehingga token hemat dan risiko salah hitung turun.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Lock className="w-4 h-4 text-amber shrink-0 mt-1" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-text m-0">Nomor HP disamarkan (K19)</h3>
              <p className="mt-1 text-xs text-text-dim m-0 leading-relaxed">
                Nomor lengkap tidak pernah muncul di log maupun respons API, selalu berbentuk <code className="font-mono text-text">0812****0109</code>.
              </p>
            </div>
          </div>
        </div>
      </Card>
    </div>
  )
}
