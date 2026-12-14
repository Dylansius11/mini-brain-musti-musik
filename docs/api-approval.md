# Approval accountability

`GET /api/people` returns `{"people": [{"name": "Head Sales", "role": "head_sales", "can_decide": ["trial", "sales", "pricing", "messaging"]}, ...]}` from `data/people.yaml`.

`POST /api/proposals/{id}/approve` accepts `{"decided_by": "Head Sales"}` and returns `{ "proposal": {...}, "rules_changed": ["K06"], "impact": {"reasked": [...], "changed_ids": [...]} }`. `POST /api/proposals/{id}/reject` accepts `{"decided_by": "Head Sales", "reason": "Tunggu konfirmasi"}` and returns `{"proposal": {...}}`; an empty or missing reason returns HTTP 400 `{"error": {"code": "invalid_request", "message": "Alasan penolakan wajib diisi."}}`.

Both actions check the named person's domain authority; `add` requires `*`. Unauthorized actions return HTTP 403 `{"error": "no_authority", "message": "Admin A (peran: admin) tidak berwenang untuk domain trial."}`. The caller supplies the name; there is no identity authentication, so this check alone does not prevent impersonation.

`GET /api/proposals` returns `{"proposals": [...]}`, optionally filtered by `status`. Each extracted proposal includes `id`, `status`, `op`, `rule_id`, `proposer`, `evidence` (`time`, `quote`), `rationale`, `authority_ok`, `effective_from`, `new_status`, `new_text`, `created_at`, `decided_by`, `decided_at`, `reason`, and `diff`. Rejections also retain `rejection_reason`. Proposals persist in the configured StateStore.

Approved versions returned by `GET /api/rules` and `GET /api/sources/{id}` include `decided_by`, `decided_at` (ISO 8601 WIB) and `proposal_id`; seed versions omit them. These fields are not included in the model's rules prompt.

`POST /api/proposals/extract` returns `already_known: true` on a proposal reused from the pending or approved inbox, and `false` on a newly created proposal.
Matching ignores whitespace differences; rejected proposals do not prevent a new pending proposal. The flag is response-only and is not persisted.

## Hosted state

`STATE_BACKEND` defaults to `auto`: it uses Upstash when
`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set (the
`KV_REST_API_URL` and `KV_REST_API_TOKEN` aliases also work). Otherwise, Vercel
uses `/tmp/brain-state`, which is ephemeral and not shared between instances;
local runs use `data/state`. Set `STATE_BACKEND=upstash` to require hosted
storage, `file` for local files, or `memory` for ephemeral in-process state.
Redis keys use the `brain:` namespace.
