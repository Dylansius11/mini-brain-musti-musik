export type AnswerStatus = 'answered' | 'unknown' | 'conflict' | 'ambiguous'
export type Verdict = 'yes' | 'no' | null

export interface Candidate {
  id: string
  label: string
  detail?: string | null
}

export interface ConflictPosition {
  source: string
  says: string
}

export interface Answer {
  status: AnswerStatus
  verdict: Verdict
  answer: string
  sources: string[]
  candidates: Candidate[]
  positions: ConflictPosition[]
  notes: string | null
}

export interface TraceStep {
  tool: string
  args: Record<string, unknown>
  result_summary: string
}

export interface UsageInfo {
  profile: string
  model: string
  calls: number
  tokens_in: number
  tokens_out: number
  latency_ms: number
}

export interface AskResponse {
  answer: Answer
  trace: TraceStep[]
  usage: UsageInfo
  as_of: string
}

export interface HealthResponse {
  ok: boolean
  model: {
    profile: string
    label: string
  }
  rules: number
  students: number
  payments: number
}

export interface ConfigResponse {
  default_profile: string
  profiles: Array<{ id: string; label: string }>
  today: string
}

export interface SampleQuestion {
  id: number
  text: string
}

export interface SamplesResponse {
  questions: SampleQuestion[]
}

export interface RuleVersion {
  effective_from: string
  status: string
  text: string
  decided_by?: string | null
  decided_at?: string | null
  proposal_id?: string | null
}

export interface RuleRecord {
  id: string
  source: string
  date: string
  domain: string
  text: string
  status: string
  effective_from: string
  supersedes: string[]
  versions: RuleVersion[]
  annotation?: string | null
}

export interface RulesResponse {
  as_of: string
  rules: RuleRecord[]
}

export type StudentStatus = 'active' | 'paused' | 'stopped'

export interface StudentRaw {
  name: string
  phone: string
  teacher: string
  status: string
  join: string
}

export interface StudentRecord {
  id: string
  name: string
  phone_masked: string
  teacher_id: string
  teacher: string
  status: StudentStatus
  sessions_left: number
  join: string
  raw: StudentRaw
  flags: string[]
}

export interface StudentsResponse {
  rows: StudentRecord[]
  flags_summary: Record<string, number>
}

export type PaymentMatchClass = 'confident' | 'weak' | 'ambiguous' | 'none'

export interface PaymentCandidate {
  student_id: string
  score: number
  reasons: string[]
}

export interface PaymentRecord {
  id: string
  date: string
  payer: string
  amount: number
  note: string | null
  match: PaymentMatchClass
  candidates: PaymentCandidate[]
  raw?: {
    payer?: string
    amount?: string
    note?: string
  }
}

export interface PaymentsResponse {
  rows: PaymentRecord[]
}

export interface CompactStudent {
  id: string
  name: string
  phone_masked?: string
  teacher?: string
  status?: StudentStatus
  sessions_left?: number
  join?: string
}

export interface NameMatchCandidate extends CompactStudent {
  score: number
  kind?: 'match' | 'near'
  reason?: string
}

export interface NameMatchByNameResponse {
  kind?: 'name'
  query?: string
  normalized?: string
  matches: NameMatchCandidate[]
  near: NameMatchCandidate[]
  ambiguous: boolean
  no_match: boolean
  note?: string
}

export interface NameMatchByPhoneResponse {
  kind: 'phone'
  query?: string
  masked: string
  students: CompactStudent[]
}

export interface NameMatchByTeacherResponse {
  kind: 'teacher'
  query?: string
  teacher: {
    id: string
    name: string
    display: string
  }
  students: CompactStudent[]
}

export type NameMatchResponse =
  | NameMatchByNameResponse
  | NameMatchByPhoneResponse
  | NameMatchByTeacherResponse

export type ProposalOp = 'set_status' | 'amend' | 'add' | 'retire'
export interface Person {
  name: string
  role: string
  can_decide: string[]
}

export function canPersonDecide(person: Person | undefined, domain: string | undefined): boolean {
  if (!person) return false
  if (person.can_decide.includes('*')) return true
  return !!domain && person.can_decide.includes(domain.toLowerCase())
}

export type ProposalStatus = 'pending' | 'approved' | 'rejected'

export interface Proposal {
  id: string
  status: ProposalStatus
  op: ProposalOp
  rule_id: string
  new_status: string | null
  new_text: string | null
  effective_from: string
  proposer: string
  authority_ok: boolean
  evidence: {
    time: string
    quote: string
  }
  rationale: string
  created_at: string
  decided_at: string | null
  decided_by: string | null
  reason?: string | null
  /** set by extract: true when an identical proposal was already in the inbox */
  already_known?: boolean
  diff?: {
    from: string
    to: string
  }
}

export interface IgnoredChatLine {
  time: string
  speaker: string
  text: string
  reason:
    | 'chatter'
    | 'acknowledgement'
    | 'question_not_decision'
    | 'no_authority'
    | 'deferred_to_meeting'
    | 'already_covered'
    | string
  explanation: string
}

export interface ExtractProposalsResponse {
  _mock?: boolean
  proposals: Proposal[]
  ignored: IgnoredChatLine[]
}

export interface ReaskedImpactItem {
  question: {
    id: number
    text: string
  }
  before: Answer
  after: Answer
  changed: boolean
}

export interface ApproveProposalResponse {
  _mock?: boolean
  proposal: Proposal
  rules_changed: string[]
  impact: {
    reasked: ReaskedImpactItem[]
    changed_ids: number[]
  }
}

export interface EvalPerQuestion {
  id: number
  pass: boolean
  status: string
  failed: string[]
}

export interface EvalRun {
  run: number
  correct: number
  total: number
  accuracy: number
  tokens_in: number
  tokens_out: number
  per_question: EvalPerQuestion[]
}

export interface EvalModelResult {
  profile: string
  model: string
  label: string
  runs: EvalRun[]
  mean_accuracy: number
  tokens_per_question: {
    in: number
    out: number
  }
  cost_usd_per_1000: number
  cost_idr_per_1000: number
  after_approval?: {
    changed: number[]
    ok: boolean
  }
}

export interface EvalResultsData {
  _mock?: boolean
  generated_at: string
  as_of: string
  runs_per_model: number
  usd_idr: number
  models: EvalModelResult[]
}

export type SourceLookupResult =
  | { kind: 'rule'; data: RuleRecord }
  | { kind: 'student'; data: StudentRecord }
  | { kind: 'payment'; data: PaymentRecord }

export class RateLimitError extends Error {
  retryAfterSeconds: number
  code: string

  constructor(message: string, retryAfterSeconds: number, code = 'rate_limited') {
    super(message)
    this.name = 'RateLimitError'
    this.retryAfterSeconds = retryAfterSeconds
    this.code = code
  }
}
