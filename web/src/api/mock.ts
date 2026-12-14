import healthFixture from '../fixtures/health.json'
import configFixture from '../fixtures/config.json'
import samplesFixture from '../fixtures/samples.json'
import askFixture from '../fixtures/ask.json'
import rulesFixture from '../fixtures/rules.json'
import studentsFixture from '../fixtures/students.clean.json'
import paymentsFixture from '../fixtures/payments.clean.json'
import proposalsExtractFixture from '../fixtures/proposals.extract.json'
import approveP01Fixture from '../fixtures/approve.p_01.json'
import approveP02Fixture from '../fixtures/approve.p_02.json'
import evalResultsFixture from '../fixtures/eval.results.json'
import type {
  ApproveProposalResponse,
  AskResponse,
  ConfigResponse,
  EvalResultsData,
  ExtractProposalsResponse,
  HealthResponse,
  NameMatchCandidate,
  NameMatchResponse,
  PaymentRecord,
  PaymentsResponse,
  Proposal,
  RuleRecord,
  RulesResponse,
  SamplesResponse,
  SourceLookupResult,
  StudentRecord,
  StudentsResponse,
} from './types'
import { RateLimitError } from './types'

export const SAMPLE_CHAT_12_DES = `Grup Admin, 12 Des 2026

09.02 Admin A: pagi gais, link meet kelas jam 4 udah aku kirim ya
09.05 Head Sales: oke makasih
09.40 Admin B: kak, murid yg budget 700an jadinya boleh free trial ga sih? bingung aku
09.52 Head Sales: Boleh, ikut SOP trial aja: asal kuis grading + video udah masuk. Catatan rapat marketing kemarin belum final, abaikan dulu
10.10 Head Sales: Satu lagi, mulai 15 Des free trial jadi 25 menit ya, 20 menit kepotong terus. Tolong SOP-nya diupdate
10.12 Admin A: siap kak
10.30 Admin B: gimana kalau trial hari minggu ditiadakan aja?
10.31 Head Sales: nanti dibahas di weekly
11.00 Admin A: ada yang liat charger aku?`

interface MockState {
  approvedIds: Set<string>
  rejectedIds: Set<string>
  decidedBy: Record<string, string>
  extractedOnce: boolean
}

const state: MockState = {
  approvedIds: new Set<string>(),
  rejectedIds: new Set<string>(),
  decidedBy: {},
  extractedOnce: false,
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function clone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T
}

function buildEffectiveRules(asOf: string): RuleRecord[] {
  const base = clone(rulesFixture.rules) as RuleRecord[]

  return base.map((rule) => {
    const versions = [...rule.versions]

    if (rule.id === 'K09' && state.approvedIds.has('p_01')) {
      versions.push({
        effective_from: '2026-12-12',
        status: 'on_hold',
        text: rule.text,
        decided_by: state.decidedBy.p_01 || 'Dylan',
      })
    }

    if (rule.id === 'K06' && state.approvedIds.has('p_02')) {
      versions.push({
        effective_from: '2026-12-15',
        status: 'active',
        text: 'Free trial berlangsung 25 menit. Jangan tawarkan diskon atau paket di luar daftar harga. One on one 5 menit dengan admin sebelum trial tidak dipakai lagi.',
        decided_by: state.decidedBy.p_02 || 'Dylan',
      })
    }

    const applicable = versions.filter((v) => v.effective_from <= asOf)
    const activeVersion = applicable[applicable.length - 1] ?? versions[0]

    let annotation = rule.annotation ?? null
    if (activeVersion.status === 'on_hold') {
      annotation = `ditahan sejak ${activeVersion.effective_from}`
    }

    return {
      ...rule,
      text: activeVersion.text,
      status: activeVersion.status,
      effective_from: activeVersion.effective_from,
      versions,
      annotation,
    }
  })
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/["""'.,?!()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function findSampleId(question: string): string | null {
  const norm = normalizeText(question)
  const samples = samplesFixture.questions

  for (const s of samples) {
    if (normalizeText(s.text) === norm) {
      return String(s.id)
    }
  }

  for (const s of samples) {
    const sn = normalizeText(s.text)
    if (sn.includes(norm) || norm.includes(sn)) {
      return String(s.id)
    }
  }

  // Keyword heuristics for typed variants in mock mode
  if (norm.includes('berapa menit') && norm.includes('trial')) return '4'
  if (norm.includes('700') && norm.includes('trial')) return '6'
  if (norm.includes('budi santoso')) return '17'
  if (norm.includes('cherry') && norm.includes('bayar')) return '18'
  if (norm.includes('0812') && norm.includes('0109')) return '19'
  if (norm.includes('sisa') && norm.includes('0')) return '20'
  if (norm.includes('dimas prakoso')) return '21'
  if (norm.includes('rina') && norm.includes('murid')) return '16'
  if (norm.includes('harga') && norm.includes('paket')) return '14'
  if (norm.includes('one on one') || norm.includes('1on1')) return '5'

  return null
}

function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0))
  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    }
  }
  return dp[m][n]
}

function similarity(a: string, b: string): number {
  if (!a || !b) return 0
  if (a === b) return 1
  const dist = levenshtein(a, b)
  return Math.max(0, 1 - dist / Math.max(a.length, b.length))
}

function scoreName(query: string, student: StudentRecord): number {
  const digitsQuery = query.replace(/\D/g, '')
  const normalizedPhoneQuery = digitsQuery.startsWith('62')
    ? `0${digitsQuery.slice(2)}`
    : digitsQuery
  const last4 = student.phone_masked.slice(-4)

  if (normalizedPhoneQuery.length >= 8 && normalizedPhoneQuery.endsWith(last4)) {
    return 1.0
  }

  const normQ = query
    .toLowerCase()
    .replace(/\b(kak|bu|pak|mbak|mas)\b/g, ' ')
    .replace(/[.,-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const normName = student.name.toLowerCase().trim()
  if (!normQ) return 0
  if (normQ === normName) return 1.0

  const qTokens = normQ.split(' ').filter(Boolean)
  const nTokens = normName.split(' ').filter(Boolean)
  if (qTokens.length > 0 && qTokens.every((t) => nTokens.includes(t))) {
    return 0.9
  }

  // Also check teacher alias queries like "rina s"
  const teacherNorm = student.teacher.toLowerCase().replace(/\bkak\b/g, '').trim()
  if (normQ === 'rina s' || normQ === 'rina' || normQ === teacherNorm) {
    return student.teacher_id === 'T-RINA' ? 0.9 : 0
  }

  const fullSim = similarity(normQ, normName)
  const tokenBest =
    qTokens.reduce((acc, qt) => {
      const bestForToken = Math.max(...nTokens.map((nt) => similarity(qt, nt)), 0)
      return acc + bestForToken
    }, 0) / qTokens.length

  const combined = Math.max(fullSim, tokenBest * 0.92)
  return Math.min(0.84, Number(combined.toFixed(2)))
}

export const mockApi = {
  async getHealth(): Promise<HealthResponse> {
    return clone(healthFixture) as HealthResponse
  },

  async getConfig(): Promise<ConfigResponse> {
    return clone(configFixture) as ConfigResponse
  },

  async getSamples(): Promise<SamplesResponse> {
    return clone(samplesFixture) as SamplesResponse
  },

  async ask(payload: {
    question: string
    as_of?: string
    profile?: string
  }): Promise<AskResponse> {
    const delay = 550 + Math.floor(Math.random() * 280)
    await sleep(delay)

    const lower = payload.question.toLowerCase().trim()
    if (lower.includes('503') || lower.includes('rate limit') || lower.includes('groq penuh')) {
      throw new RateLimitError('Groq sedang penuh. Coba lagi dalam 18 detik.', 18)
    }

    const asOf = payload.as_of || configFixture.today
    const sampleId = findSampleId(payload.question)
    const responses = askFixture.responses as Record<string, AskResponse>

    if (sampleId && responses[sampleId]) {
      const res = clone(responses[sampleId])
      res.as_of = asOf

      // Reflect approved proposals dynamically
      if (sampleId === '6' && state.approvedIds.has('p_01') && asOf >= '2026-12-12') {
        res.answer = clone(approveP01Fixture.impact.reasked[0].after) as AskResponse['answer']
      }
      if (sampleId === '4' && state.approvedIds.has('p_02') && asOf >= '2026-12-15') {
        res.answer = clone(approveP02Fixture.impact.reasked[0].after) as AskResponse['answer']
      }
      if (payload.profile) {
        res.usage.profile = payload.profile
      }
      return res
    }

    return {
      answer: {
        status: 'unknown',
        verdict: null,
        answer:
          'Tidak tahu. Tidak ada aturan atau data yang menjawab pertanyaan ini secara langsung di mode contoh.',
        sources: [],
        candidates: [],
        positions: [],
        notes: 'Pilih salah satu dari 21 pertanyaan tim di atas untuk melihat jawaban contoh.',
      },
      trace: [],
      usage: {
        profile: payload.profile || 'strong',
        model: 'openai/gpt-oss-120b',
        calls: 1,
        tokens_in: 2150,
        tokens_out: 95,
        latency_ms: delay,
      },
      as_of: asOf,
    }
  },

  async getRules(asOf?: string): Promise<RulesResponse> {
    const effectiveDate = asOf || configFixture.today
    return {
      as_of: effectiveDate,
      rules: buildEffectiveRules(effectiveDate),
    }
  },

  async getSource(id: string, asOf?: string): Promise<SourceLookupResult> {
    const cleanId = id.toUpperCase()
    if (cleanId.startsWith('K')) {
      const rules = buildEffectiveRules(asOf || configFixture.today)
      const found = rules.find((r) => r.id === cleanId)
      if (!found) throw new Error(`Aturan ${cleanId} tidak ditemukan`)
      return { kind: 'rule', data: found }
    }
    if (cleanId.startsWith('M')) {
      const found = (studentsFixture.rows as StudentRecord[]).find((s) => s.id === cleanId)
      if (!found) throw new Error(`Murid ${cleanId} tidak ditemukan`)
      return { kind: 'student', data: clone(found) }
    }
    if (cleanId.startsWith('P')) {
      const found = (paymentsFixture.rows as PaymentRecord[]).find((p) => p.id === cleanId)
      if (!found) throw new Error(`Pembayaran ${cleanId} tidak ditemukan`)
      return { kind: 'payment', data: clone(found) }
    }
    throw new Error(`Sumber ${cleanId} tidak dikenali`)
  },

  async getStudents(): Promise<StudentsResponse> {
    return clone(studentsFixture) as StudentsResponse
  },

  async getPayments(): Promise<PaymentsResponse> {
    return clone(paymentsFixture) as PaymentsResponse
  },

  async matchName(name: string): Promise<NameMatchResponse> {
    await sleep(160)
    const trimmed = name.trim()
    const rows = studentsFixture.rows as StudentRecord[]

    // Check if query is a teacher alias ("rina s")
    const norm = trimmed.toLowerCase().replace(/\./g, '').trim()
    if (norm === 'rina s' || norm === 'rina' || norm === 'kak rina') {
      const rinaStudents = rows
        .filter((s) => s.teacher_id === 'T-RINA')
        .map((s) => ({
          id: s.id,
          name: s.name,
          teacher: s.teacher,
          status: s.status,
          sessions_left: s.sessions_left,
          score: 0.9,
          kind: 'match' as const,
        }))
      return {
        query: trimmed,
        matches: rinaStudents,
        near: [],
        ambiguous: true,
        no_match: false,
        note: '"rina s" dinormalisasi ke guru Kak Rina (Rina Susanti). Menampilkan semua muridnya.',
      }
    }

    const scored: NameMatchCandidate[] = rows
      .map((s) => ({
        id: s.id,
        name: s.name,
        teacher: s.teacher,
        status: s.status,
        sessions_left: s.sessions_left,
        score: scoreName(trimmed, s),
      }))
      .sort((a, b) => b.score - a.score)

    const matches = scored
      .filter((c) => c.score >= 0.85)
      .map((c) => ({ ...c, kind: 'match' as const }))
    const near = scored
      .filter((c) => c.score >= 0.6 && c.score < 0.85)
      .slice(0, 4)
      .map((c) => ({ ...c, kind: 'near' as const }))

    return {
      query: trimmed,
      matches,
      near,
      ambiguous: matches.length >= 2,
      no_match: matches.length === 0,
    }
  },

  async extractProposals(_chat: string): Promise<ExtractProposalsResponse> {
    await sleep(450)
    state.extractedOnce = true
    const data = clone(proposalsExtractFixture) as ExtractProposalsResponse
    data.proposals = data.proposals.map((p) => {
      if (state.approvedIds.has(p.id)) {
        return {
          ...p,
          status: 'approved',
          decided_by: state.decidedBy[p.id] || 'Dylan',
          decided_at: new Date().toISOString(),
        }
      }
      if (state.rejectedIds.has(p.id)) {
        return {
          ...p,
          status: 'rejected',
          decided_by: state.decidedBy[p.id] || 'Dylan',
          decided_at: new Date().toISOString(),
        }
      }
      return p
    })
    return data
  },

  async getProposals(): Promise<{ proposals: Proposal[] }> {
    if (!state.extractedOnce) {
      return { proposals: [] }
    }
    const data = await this.extractProposals('')
    return { proposals: data.proposals }
  },

  async approveProposal(id: string, decidedBy: string): Promise<ApproveProposalResponse> {
    await sleep(420)
    state.approvedIds.add(id)
    state.rejectedIds.delete(id)
    state.decidedBy[id] = decidedBy

    const base =
      id === 'p_01'
        ? (clone(approveP01Fixture) as ApproveProposalResponse)
        : (clone(approveP02Fixture) as ApproveProposalResponse)

    base.proposal.decided_by = decidedBy
    base.proposal.decided_at = new Date().toISOString()
    return base
  },

  async rejectProposal(id: string, decidedBy: string): Promise<{ proposal: Proposal }> {
    await sleep(220)
    state.rejectedIds.add(id)
    state.approvedIds.delete(id)
    state.decidedBy[id] = decidedBy

    const found = (proposalsExtractFixture.proposals as Proposal[]).find((p) => p.id === id)
    if (!found) throw new Error(`Usulan ${id} tidak ditemukan`)
    return {
      proposal: {
        ...clone(found),
        status: 'rejected',
        decided_by: decidedBy,
        decided_at: new Date().toISOString(),
      },
    }
  },

  async resetState(): Promise<{ ok: boolean }> {
    await sleep(180)
    state.approvedIds.clear()
    state.rejectedIds.clear()
    state.decidedBy = {}
    state.extractedOnce = false
    return { ok: true }
  },

  async getEvalResults(): Promise<EvalResultsData | { results: null }> {
    return clone(evalResultsFixture) as EvalResultsData
  },
}
