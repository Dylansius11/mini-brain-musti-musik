"""Typer CLI entry point for Company Brain Mini."""

from __future__ import annotations

import json

import typer
import uvicorn

from brain.agent import BrainAgent
from brain.config import load_config
from brain.evalkit import (
    format_results_table,
    merge_profile_summaries,
    run_after_approval_eval,
    run_eval,
)
from brain.llm import ModelClient
from brain.rules import RulesStore

app = typer.Typer(help="Company Brain Mini CLI for Musti Musik.", no_args_is_help=True)


def _validate_key_pref(key: str) -> str:
    pref = key.strip().lower()
    if pref not in {"primary", "fallback"}:
        raise typer.BadParameter("--key must be 'primary' or 'fallback'")
    return pref


@app.command()
def ask(
    question: str = typer.Argument(..., help="Question to ask in Indonesian."),
    profile: str | None = typer.Option(None, "--profile", help="Model profile from models.yaml."),
    as_of: str | None = typer.Option(None, "--as-of", help="Effective date YYYY-MM-DD."),
    key: str = typer.Option(
        "primary",
        "--key",
        help="Preferred API key order: primary or fallback.",
    ),
) -> None:
    """Ask one question and print the structured Answer JSON."""
    pref = _validate_key_pref(key)
    cfg = load_config()
    rules = RulesStore(cfg.data_dir / "rules.yaml", cfg.state_dir / "rules.overlay.yaml")
    llm = ModelClient(cfg, max_wait_s=65.0, keys=cfg.get_api_keys(prefer=pref))
    try:
        agent = BrainAgent(cfg, llm, rules)
        resp = agent.ask(question, as_of=as_of, profile_id=profile)
    finally:
        llm.close()
    typer.echo(json.dumps(resp.model_dump(mode="json"), indent=2, ensure_ascii=False))


@app.command(name="eval")
def eval_cmd(
    profiles: str = typer.Option(
        "strong,alt",
        "--profiles",
        help="Comma-separated profile IDs from models.yaml.",
    ),
    runs: int = typer.Option(3, "--runs", min=1, help="Number of runs per profile."),
    only: str | None = typer.Option(
        None,
        "--only",
        help="Comma-separated question IDs to run (e.g. 4,6,17).",
    ),
    variants: bool = typer.Option(
        False,
        "--variants",
        help="Run against eval/variants.yaml instead of eval/gold.yaml.",
    ),
    after_approval: bool = typer.Option(
        False,
        "--after-approval",
        help="Apply expected proposals in temp overlay and verify changed == [4, 6].",
    ),
    force: bool = typer.Option(
        False,
        "--force",
        help="Ignore cached JSONL runs and re-run from scratch.",
    ),
    key: str = typer.Option(
        "primary",
        "--key",
        help="Preferred API key order: primary or fallback.",
    ),
) -> None:
    """Run deterministic evaluation across model profiles."""
    pref = _validate_key_pref(key)
    cfg = load_config()
    profile_list = [p.strip() for p in profiles.split(",") if p.strip()]
    only_ids = (
        {int(x.strip()) for x in only.split(",") if x.strip()}
        if only
        else None
    )

    llm = ModelClient(cfg, max_wait_s=75.0, keys=cfg.get_api_keys(prefer=pref))
    try:
        if after_approval:
            target = profile_list[0] if profile_list else cfg.default_profile
            summary = run_after_approval_eval(
                cfg,
                llm,
                profile_id=target,
                force=force,
                log_fn=typer.echo,
            )
            typer.echo(json.dumps(summary, indent=2, ensure_ascii=False))
            if not summary["ok"]:
                raise typer.Exit(code=1)
            return

        dataset = "variants" if variants else "gold"
        results = run_eval(
            cfg,
            llm,
            profiles=profile_list,
            runs=runs,
            only_ids=only_ids,
            dataset_name=dataset,
            force=force,
            log_fn=typer.echo,
        )
        typer.echo("")
        typer.echo(format_results_table(results))
    finally:
        llm.close()


@app.command()
def table(
    variants: bool = typer.Option(
        False,
        "--variants",
        help="Print table for eval/variants_results.json instead of eval/results.json.",
    ),
) -> None:
    """Print the Markdown evaluation table with list-price cost per 1,000 questions."""
    cfg = load_config()
    dataset = "variants" if variants else "gold"
    merged = merge_profile_summaries(cfg, dataset_name=dataset, write=True)
    if merged is not None:
        typer.echo(format_results_table(merged))
        return
    path = cfg.eval_dir / ("variants_results.json" if variants else "results.json")
    if not path.exists():
        typer.echo(f"No results file found at {path}. Run `uv run brain eval` first.")
        raise typer.Exit(code=1)
    data = json.loads(path.read_text(encoding="utf-8"))
    typer.echo(format_results_table(data))


@app.command()
def serve(
    host: str = typer.Option("127.0.0.1", help="Bind host."),
    port: int = typer.Option(8000, help="Bind port."),
) -> None:
    """Run the FastAPI server."""
    uvicorn.run("brain.api:app", host=host, port=port, reload=False)


if __name__ == "__main__":
    app()
