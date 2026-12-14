import { mockApi } from './mock'
import {
  RateLimitError,
  type ApproveProposalResponse,
  type AskResponse,
  type ConfigResponse,
  type EvalResultsData,
  type ExtractProposalsResponse,
  type HealthResponse,
  type NameMatchResponse,
  type PaymentRecord,
  type PaymentsResponse,
  type Proposal,
  type RuleRecord,
  type RulesResponse,
  type SamplesResponse,
  type SourceLookupResult,
  type StudentRecord,
  type StudentsResponse,
} from './types'

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) || '/api'

export function isMockMode(): boolean {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    if (params.get('mock') === '1') return true
    if (params.get('mock') === '0') return false
  }
  return import.meta.env.VITE_MOCK === '1'
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE.replace(/\/$/, '')}${path}`
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })

  if (res.status === 503 || res.status === 429) {
    let body: { error?: { code?: string; message?: string }; retry_after_s?: number } = {}
    try {
      body = (await res.json()) as typeof body
    } catch {
      // ignore json parse failure
    }
    const retryAfter =
      body.retry_after_s ?? Number(res.headers.get('retry-after') || '15')
    throw new RateLimitError(
      body.error?.message || `Groq sedang penuh. Coba lagi dalam ${retryAfter} detik.`,
      retryAfter,
      body.error?.code || 'rate_limited',
    )
  }

  if (!res.ok) {
    let msg = `Permintaan gagal (${res.status})`
    try {
      const body = (await res.json()) as { error?: { message?: string }; detail?: string }
      msg = body.error?.message || body.detail || msg
    } catch {
      // ignore
    }
    throw new Error(msg)
  }

  return (await res.json()) as T
}

function normalizeSourceResponse(id: string, raw: unknown): SourceLookupResult {
  if (raw && typeof raw === 'object' && 'kind' in raw && 'data' in raw) {
    return raw as SourceLookupResult
  }
  const cleanId = id.toUpperCase()
  if (cleanId.startsWith('K')) {
    return { kind: 'rule', data: raw as RuleRecord }
  }
  if (cleanId.startsWith('M')) {
    return { kind: 'student', data: raw as StudentRecord }
  }
  return { kind: 'payment', data: raw as PaymentRecord }
}

export const api = {
  getHealth(): Promise<HealthResponse> {
    if (isMockMode()) return mockApi.getHealth()
    return requestJson<HealthResponse>('/health')
  },

  getConfig(): Promise<ConfigResponse> {
    if (isMockMode()) return mockApi.getConfig()
    return requestJson<ConfigResponse>('/config')
  },

  getSamples(): Promise<SamplesResponse> {
    if (isMockMode()) return mockApi.getSamples()
    return requestJson<SamplesResponse>('/samples')
  },

  ask(payload: { question: string; as_of?: string; profile?: string }): Promise<AskResponse> {
    if (isMockMode()) return mockApi.ask(payload)
    return requestJson<AskResponse>('/ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  getRules(asOf?: string): Promise<RulesResponse> {
    if (isMockMode()) return mockApi.getRules(asOf)
    const qs = asOf ? `?as_of=${encodeURIComponent(asOf)}` : ''
    return requestJson<RulesResponse>(`/rules${qs}`)
  },

  async getSource(id: string, asOf?: string): Promise<SourceLookupResult> {
    if (isMockMode()) return mockApi.getSource(id, asOf)
    const qs = asOf ? `?as_of=${encodeURIComponent(asOf)}` : ''
    const raw = await requestJson<unknown>(`/sources/${encodeURIComponent(id)}${qs}`)
    return normalizeSourceResponse(id, raw)
  },

  getStudents(): Promise<StudentsResponse> {
    if (isMockMode()) return mockApi.getStudents()
    return requestJson<StudentsResponse>('/data/students')
  },

  getPayments(): Promise<PaymentsResponse> {
    if (isMockMode()) return mockApi.getPayments()
    return requestJson<PaymentsResponse>('/data/payments')
  },

  matchName(name: string): Promise<NameMatchResponse> {
    if (isMockMode()) return mockApi.matchName(name)
    return requestJson<NameMatchResponse>('/data/match-name', {
      method: 'POST',
      body: JSON.stringify({ name }),
    })
  },

  extractProposals(chat: string): Promise<ExtractProposalsResponse> {
    if (isMockMode()) return mockApi.extractProposals(chat)
    return requestJson<ExtractProposalsResponse>('/proposals/extract', {
      method: 'POST',
      body: JSON.stringify({ chat }),
    })
  },

  getProposals(status?: string): Promise<{ proposals: Proposal[] }> {
    if (isMockMode()) return mockApi.getProposals()
    const qs = status ? `?status=${encodeURIComponent(status)}` : ''
    return requestJson<{ proposals: Proposal[] }>(`/proposals${qs}`)
  },

  approveProposal(id: string, decidedBy: string): Promise<ApproveProposalResponse> {
    if (isMockMode()) return mockApi.approveProposal(id, decidedBy)
    return requestJson<ApproveProposalResponse>(`/proposals/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: JSON.stringify({ decided_by: decidedBy }),
    })
  },

  rejectProposal(id: string, decidedBy: string, reason?: string): Promise<{ proposal: Proposal }> {
    if (isMockMode()) return mockApi.rejectProposal(id, decidedBy)
    return requestJson<{ proposal: Proposal }>(`/proposals/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: JSON.stringify({ decided_by: decidedBy, reason }),
    })
  },

  resetState(): Promise<{ ok?: boolean }> {
    if (isMockMode()) return mockApi.resetState()
    return requestJson<{ ok?: boolean }>('/state/reset', {
      method: 'POST',
    })
  },

  getEvalResults(): Promise<EvalResultsData | { results: null }> {
    if (isMockMode()) return mockApi.getEvalResults()
    return requestJson<EvalResultsData | { results: null }>('/eval/results')
  },
}
