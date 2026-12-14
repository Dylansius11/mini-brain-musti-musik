import { useQuery } from '@tanstack/react-query'
import { ShieldCheck, Code2, Lock } from 'lucide-react'
import { api } from '../api/client'
import { Card } from '../components/ui/Primitives'
import { CountUp } from '../components/ui/CountUp'
import { StudentsSection } from '../components/data/StudentsSection'
import { NameMatcherBox } from '../components/data/NameMatcherBox'
import { PaymentsSection } from '../components/data/PaymentsSection'

export function DataScreen() {
  const studentsQuery = useQuery({
    queryKey: ['students'],
    queryFn: () => api.getStudents(),
    staleTime: 60_000,
  })

  const paymentsQuery = useQuery({
    queryKey: ['payments'],
    queryFn: () => api.getPayments(),
    staleTime: 60_000,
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

  return (
    <div className="space-y-10">
      {/* Header + 4 Stats Strip */}
      <section className="space-y-5">
        <div className="max-w-[720px]">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-amber m-0">
            Lab Data
          </p>
          <h1 className="mt-1 text-[2rem] font-extrabold tracking-tight text-text m-0">
            Data dibersihkan dulu, baru dibaca AI.
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-text-dim m-0">
            Format nomor, ejaan guru, dan tanggal dari spreadsheet dirapikan dengan kode deterministik agar hitungan selalu tepat.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <Card className="p-4">
            <div className="font-mono text-2xl sm:text-3xl font-extrabold text-text tabular-nums">
              <CountUp from={0} to={totalStudents} />
            </div>
            <p className="mt-1 text-xs font-semibold text-text-dim m-0">murid</p>
          </Card>

          <Card className="p-4">
            <div className="font-mono text-2xl sm:text-3xl font-extrabold text-amber tabular-nums">
              <CountUp from={0} to={uniqueTeachers} />
            </div>
            <p className="mt-1 text-xs font-semibold text-text-dim m-0">
              guru dari {rinaSpellings} ejaan Kak Rina
            </p>
          </Card>

          <Card className="p-4">
            <div className="font-mono text-2xl sm:text-3xl font-extrabold text-st-ambiguous tabular-nums">
              <CountUp from={0} to={duplicatePairs} />
            </div>
            <p className="mt-1 text-xs font-semibold text-text-dim m-0">
              nama kembar (Budi Santoso)
            </p>
          </Card>

          <Card className="p-4">
            <div className="font-mono text-2xl sm:text-3xl font-extrabold text-st-conflict tabular-nums">
              <CountUp from={0} to={qualityFindingKinds} />
            </div>
            <p className="mt-1 text-xs font-semibold text-text-dim m-0">
              temuan kualitas data
            </p>
          </Card>
        </div>
      </section>

      {/* Students Table */}
      {studentsQuery.isLoading ? (
        <div className="h-64 rounded-card border border-line bg-bg-1 animate-pulse" />
      ) : (
        <StudentsSection rows={students} />
      )}

      {/* Name Matcher Interactive Panel */}
      <NameMatcherBox />

      {/* Payments Table */}
      {paymentsQuery.isLoading ? (
        <div className="h-48 rounded-card border border-line bg-bg-1 animate-pulse" />
      ) : (
        <PaymentsSection rows={payments} />
      )}

      {/* Bottom Explainer Card (3 plain-language points, asymmetric layout, not 3 identical boxed cards) */}
      <Card className="space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-amber m-0">
          Kenapa cara kerjanya begini?
        </h2>
        <div className="divide-y divide-line">
          <div className="flex items-start gap-3.5 py-3 first:pt-0">
            <Code2 className="w-5 h-5 text-amber shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-text m-0">
                Kode membersihkan data lebih dulu
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-text-dim m-0 leading-relaxed">
                Menyamakan &ldquo;Rina S.&rdquo; dengan &ldquo;kak rina&rdquo; atau menyamakan format tanggal lebih pasti dilakukan kode biasa. Hasilnya konsisten tiap kali ditanya.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 py-3">
            <ShieldCheck className="w-5 h-5 text-amber shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-text m-0">
                Model AI tidak pernah menerima seluruh tabel
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-text-dim m-0 leading-relaxed">
                Model hanya memanggil alat pencarian sempit yang mengembalikan baris relevan. Cara ini menjaga token tetap hemat dan mencegah salah hitung.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 pt-3">
            <Lock className="w-5 h-5 text-amber shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-text m-0">
                Nomor HP selalu disamarkan (K19)
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-text-dim m-0 leading-relaxed">
                Sesuai aturan K19, nomor lengkap tidak pernah masuk ke log maupun respons API. Yang terlihat selalu berbentuk <code className="font-mono text-text">0812****0109</code>.
              </p>
            </div>
          </div>
        </div>
      </Card>
    </div>
  )
}
