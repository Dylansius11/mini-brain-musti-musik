"""Resumable evaluation runner, results builder, and markdown table formatter (SPEC 7)."""

from __future__ import annotations

import json
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import yaml

from brain.agent import BrainAgent
from brain.config import AppConfig, ModelProfile
from brain.grader import answer_changed, grade_answer
from brain.llm import ModelClient
from brain.privacy import mask_phones_in_obj
from brain.rules import RulesStore

WIB = timezone(timedelta(hours=7))


def load_eval_dataset(path: Path) -> dict[str, Any]:
    raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    return raw


def _read_jsonl_cache(path: Path) -> dict[int, dict[str, Any]]:
    cached: dict[int, dict[str, Any]] = {}
    if not path.exists():
        return cached
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        item = json.loads(line)
        cached[int(item["id"])] = item
    return cached


def _append_jsonl(path: Path, record: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    safe = mask_phones_in_obj(record)
    with path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(safe, ensure_ascii=False) + "\n")


def compute_cost_per_1000(
    mean_in: float,
    mean_out: float,
    profile: ModelProfile,
    usd_idr: float,
) -> tuple[float, int]:
    """Compute list-price USD and IDR per 1,000 questions (SPEC 7)."""
    cost_usd = (
        mean_in * profile.price_usd_per_m.input
        + mean_out * profile.price_usd_per_m.output
    ) / 1_000_000.0 * 1000.0
    cost_idr = round(cost_usd * usd_idr)
    return round(cost_usd, 3), int(cost_idr)


def _apply_expected_proposals(
    store: RulesStore,
    gold_data: dict[str, Any],
) -> None:
    """Apply the expected 12 Des proposals from gold.yaml into a temporary overlay."""
    proposals_cfg = gold_data.get("proposals", {}).get("expected", [])
    for item in proposals_cfg:
        op = item["op"]
        rule_id = item["rule_id"]
        eff = str(item["effective_from"])
        if op == "set_status":
            store.append_version(rule_id, effective_from=eff, status=str(item["new_status"]))
        elif op == "amend":
            current = store.get_rule(rule_id, eff)
            current_text = current["text"] if current else ""
            # Replace 20 menit with 25 menit cleanly when amending from gold spec
            new_text = current_text.replace("20 menit", "25 menit")
            store.append_version(rule_id, effective_from=eff, status="active", text=new_text)


def run_eval(
    config: AppConfig,
    llm: ModelClient,
    *,
    profiles: list[str],
    runs: int = 3,
    only_ids: set[int] | None = None,
    dataset_name: str = "gold",
    force: bool = False,
    log_fn: Any = None,
) -> dict[str, Any]:
    """Run resumable evaluation across profiles and runs; writes eval/results.json for gold."""
    dataset_path = config.eval_dir / (
        "variants.yaml" if dataset_name == "variants" else "gold.yaml"
    )
    dataset = load_eval_dataset(dataset_path)
    as_of = str(dataset.get("as_of", config.today))
    questions = dataset["questions"]
    if only_ids is not None:
        questions = [q for q in questions if int(q["id"]) in only_ids]

    runs_dir = config.eval_dir / "runs"
    runs_dir.mkdir(parents=True, exist_ok=True)

    # Load existing results.json if doing a partial profile run on gold so we preserve other models.
    results_path = config.eval_dir / (
        "variants_results.json" if dataset_name == "variants" else "results.json"
    )
    existing_models: dict[str, dict[str, Any]] = {}
    if results_path.exists() and only_ids is None:
        prev = json.loads(results_path.read_text(encoding="utf-8"))
        for m in prev.get("models", []):
            existing_models[m["profile"]] = m

    # Always evaluate baseline against clean seed rules (no overlay).
    with tempfile.TemporaryDirectory() as tmpdir:
        seed_store = RulesStore(config.data_dir / "rules.yaml", Path(tmpdir) / "overlay.yaml")
        agent = BrainAgent(config, llm, seed_store)

        model_entries: dict[str, dict[str, Any]] = dict(existing_models)

        for profile_id in profiles:
            prof = config.get_profile(profile_id)
            run_summaries: list[dict[str, Any]] = []
            total_in_all = 0
            total_out_all = 0
            total_q_all = 0

            for run_num in range(1, runs + 1):
                cache_path = runs_dir / f"{dataset_name}_{profile_id}_run{run_num}.jsonl"
                if force and cache_path.exists():
                    cache_path.unlink()
                cache = _read_jsonl_cache(cache_path)

                per_question: list[dict[str, Any]] = []
                run_in = 0
                run_out = 0
                correct = 0

                for q_item in questions:
                    qid = int(q_item["id"])
                    if qid in cache:
                        rec = cache[qid]
                    else:
                        if log_fn:
                            log_fn(
                                f"[{dataset_name}:{profile_id} run {run_num}/{runs}] Q{qid}..."
                            )
                        resp = agent.ask(
                            str(q_item["q"]),
                            as_of=as_of,
                            profile_id=profile_id,
                            max_wait_s=75.0,
                        )
                        rec = {
                            "id": qid,
                            "q": str(q_item["q"]),
                            "as_of": as_of,
                            "profile": profile_id,
                            "model": resp.usage.model,
                            "answer": resp.answer.model_dump(mode="json"),
                            "trace": [t.model_dump(mode="json") for t in resp.trace],
                            "usage": resp.usage.model_dump(mode="json"),
                        }
                        _append_jsonl(cache_path, rec)
                        cache[qid] = rec

                    grade = grade_answer(rec["answer"], q_item)
                    per_question.append(grade.to_dict())
                    if grade.passed:
                        correct += 1
                    usage = rec.get("usage") or {}
                    run_in += int(usage.get("tokens_in") or 0)
                    run_out += int(usage.get("tokens_out") or 0)
                    if log_fn:
                        mark = "PASS" if grade.passed else f"FAIL({','.join(grade.failed)})"
                        log_fn(
                            f"  Q{qid:02d} {mark} status={grade.status} "
                            f"in={usage.get('tokens_in', 0)} out={usage.get('tokens_out', 0)}"
                        )

                total_q = len(questions)
                accuracy = round(correct / total_q, 3) if total_q else 0.0
                run_summaries.append(
                    {
                        "run": run_num,
                        "correct": correct,
                        "total": total_q,
                        "accuracy": accuracy,
                        "tokens_in": run_in,
                        "tokens_out": run_out,
                        "per_question": per_question,
                    }
                )
                total_in_all += run_in
                total_out_all += run_out
                total_q_all += total_q

            mean_acc = (
                round(sum(r["accuracy"] for r in run_summaries) / len(run_summaries), 3)
                if run_summaries
                else 0.0
            )
            mean_in = round(total_in_all / total_q_all) if total_q_all else 0
            mean_out = round(total_out_all / total_q_all) if total_q_all else 0
            cost_usd, cost_idr = compute_cost_per_1000(mean_in, mean_out, prof, config.usd_idr)

            entry: dict[str, Any] = {
                "profile": prof.id,
                "model": prof.model,
                "label": prof.label,
                "runs": run_summaries,
                "mean_accuracy": mean_acc,
                "tokens_per_question": {"in": mean_in, "out": mean_out},
                "cost_usd_per_1000": cost_usd,
                "cost_idr_per_1000": cost_idr,
            }
            if profile_id in existing_models and "after_approval" in existing_models[profile_id]:
                entry["after_approval"] = existing_models[profile_id]["after_approval"]
            model_entries[profile_id] = entry

    # Preserve profile order from config.eval_profiles
    ordered_models: list[dict[str, Any]] = []
    for pid in config.eval_profiles:
        if pid in model_entries:
            ordered_models.append(model_entries[pid])
    for pid, entry in model_entries.items():
        if pid not in config.eval_profiles:
            ordered_models.append(entry)

    payload = {
        "generated_at": datetime.now(WIB).isoformat(timespec="seconds"),
        "as_of": as_of,
        "runs_per_model": runs,
        "usd_idr": config.usd_idr,
        "models": ordered_models,
    }

    if only_ids is None:
        results_path.write_text(
            json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
    return payload


def run_after_approval_eval(
    config: AppConfig,
    llm: ModelClient,
    *,
    profile_id: str | None = None,
    force: bool = False,
    log_fn: Any = None,
) -> dict[str, Any]:
    """Apply expected proposals in temp overlay, re-ask all 21 at 2026-12-15, check changed."""
    pid = profile_id or config.default_profile
    gold = load_eval_dataset(config.eval_dir / "gold.yaml")
    after_cfg = gold["after_approval"]
    as_of_after = str(after_cfg["as_of"])
    expected_changed = [int(x) for x in after_cfg["changed"]]
    expected_answers_by_id = {int(a["id"]): a for a in after_cfg["answers"]}

    runs_dir = config.eval_dir / "runs"
    runs_dir.mkdir(parents=True, exist_ok=True)

    # Load run 1 baseline cache (or run baseline if missing)
    baseline_cache_path = runs_dir / f"gold_{pid}_run1.jsonl"
    baseline_cache = _read_jsonl_cache(baseline_cache_path)

    after_cache_path = runs_dir / f"after_approval_{pid}.jsonl"
    if force and after_cache_path.exists():
        after_cache_path.unlink()
    after_cache = _read_jsonl_cache(after_cache_path)

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        seed_store = RulesStore(config.data_dir / "rules.yaml", tmp_path / "seed_overlay.yaml")
        base_agent = BrainAgent(config, llm, seed_store)

        approved_store = RulesStore(
            config.data_dir / "rules.yaml",
            tmp_path / "approved_overlay.yaml",
        )
        _apply_expected_proposals(approved_store, gold)
        approved_agent = BrainAgent(config, llm, approved_store)

        changed_ids: list[int] = []
        after_grades: list[dict[str, Any]] = []

        for q_item in gold["questions"]:
            qid = int(q_item["id"])
            if qid not in baseline_cache:
                if log_fn:
                    log_fn(f"[baseline:{pid}] Q{qid}...")
                b_resp = base_agent.ask(
                    str(q_item["q"]),
                    as_of=str(gold["as_of"]),
                    profile_id=pid,
                    max_wait_s=75.0,
                )
                b_rec = {
                    "id": qid,
                    "q": str(q_item["q"]),
                    "as_of": str(gold["as_of"]),
                    "profile": pid,
                    "model": b_resp.usage.model,
                    "answer": b_resp.answer.model_dump(mode="json"),
                    "trace": [t.model_dump(mode="json") for t in b_resp.trace],
                    "usage": b_resp.usage.model_dump(mode="json"),
                }
                _append_jsonl(baseline_cache_path, b_rec)
                baseline_cache[qid] = b_rec

            if qid in after_cache:
                a_rec = after_cache[qid]
            else:
                if log_fn:
                    log_fn(f"[after_approval:{pid} as_of={as_of_after}] Q{qid}...")
                a_resp = approved_agent.ask(
                    str(q_item["q"]),
                    as_of=as_of_after,
                    profile_id=pid,
                    max_wait_s=75.0,
                )
                a_rec = {
                    "id": qid,
                    "q": str(q_item["q"]),
                    "as_of": as_of_after,
                    "profile": pid,
                    "model": a_resp.usage.model,
                    "answer": a_resp.answer.model_dump(mode="json"),
                    "trace": [t.model_dump(mode="json") for t in a_resp.trace],
                    "usage": a_resp.usage.model_dump(mode="json"),
                }
                _append_jsonl(after_cache_path, a_rec)
                after_cache[qid] = a_rec

            did_change = answer_changed(baseline_cache[qid]["answer"], a_rec["answer"])
            if did_change:
                changed_ids.append(qid)
            if qid in expected_answers_by_id:
                g = grade_answer(a_rec["answer"], expected_answers_by_id[qid])
                after_grades.append(g.to_dict())
                if log_fn:
                    log_fn(
                        f"  Q{qid:02d} after_approval grade={'PASS' if g.passed else g.failed}"
                    )

        # Also verify before_effective (as_of 2026-12-14 with approved overlay)
        before_eff_cfg = after_cfg.get("before_effective")
        before_eff_ok = True
        before_eff_grades: list[dict[str, Any]] = []
        if before_eff_cfg:
            be_as_of = str(before_eff_cfg["as_of"])
            q_text_by_id = {int(q["id"]): str(q["q"]) for q in gold["questions"]}
            for be_item in before_eff_cfg.get("answers", []):
                be_qid = int(be_item["id"])
                be_resp = approved_agent.ask(
                    q_text_by_id[be_qid],
                    as_of=be_as_of,
                    profile_id=pid,
                    max_wait_s=75.0,
                )
                g = grade_answer(be_resp.answer.model_dump(mode="json"), be_item)
                before_eff_grades.append(g.to_dict())
                if not g.passed:
                    before_eff_ok = False

    answers_ok = all(g["pass"] for g in after_grades)
    ok = (changed_ids == expected_changed) and answers_ok and before_eff_ok
    summary = {
        "profile": pid,
        "changed": changed_ids,
        "expected_changed": expected_changed,
        "after_answers": after_grades,
        "before_effective": before_eff_grades,
        "ok": ok,
    }

    # Persist into eval/results.json if present
    results_path = config.eval_dir / "results.json"
    if results_path.exists():
        data = json.loads(results_path.read_text(encoding="utf-8"))
        for m in data.get("models", []):
            if m["profile"] == pid:
                m["after_approval"] = {"changed": changed_ids, "ok": ok}
        results_path.write_text(
            json.dumps(data, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )

    return summary


def format_results_table(results: dict[str, Any]) -> str:
    """Format eval/results.json as a compact Markdown table (SPEC 7)."""
    lines = [
        "| Profile | Model | Runs | Mean Acc | Tokens/Q (in / out) | "
        "Cost/1,000 Q (USD) | Cost/1,000 Q (IDR) | After Approval |",
        "|---|---|---|---:|---:|---:|---:|---|",
    ]
    for m in results.get("models", []):
        runs_str = ", ".join(f"{r['correct']}/{r['total']}" for r in m.get("runs", []))
        acc_pct = f"{m.get('mean_accuracy', 0.0) * 100:.1f}%"
        tpq = m.get("tokens_per_question", {})
        tok_str = f"{tpq.get('in', 0):,} / {tpq.get('out', 0):,}"
        usd_str = f"${m.get('cost_usd_per_1000', 0.0):.2f}"
        idr_str = f"Rp {int(m.get('cost_idr_per_1000', 0)):,}"
        aa = m.get("after_approval")
        if aa is None:
            aa_str = "-"
        else:
            aa_str = f"{'PASS' if aa.get('ok') else 'FAIL'} {aa.get('changed', [])}"
        lines.append(
            f"| `{m['profile']}` | `{m['model']}` | {runs_str} | {acc_pct} | "
            f"{tok_str} | {usd_str} | {idr_str} | {aa_str} |"
        )
    lines.append("")
    lines.append(
        "Note: Real spend is Rp 0 (Groq free tier). Costs above are computed at "
        f"Groq list prices from models.yaml (1 USD = Rp {int(results.get('usd_idr', 16500)):,})."
    )
    return "\n".join(lines)
