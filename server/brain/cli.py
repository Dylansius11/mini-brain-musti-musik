"""Typer CLI entry point for Company Brain Mini."""

from __future__ import annotations

import json

import typer
import uvicorn

from brain.agent import BrainAgent
from brain.config import load_config
from brain.llm import ModelClient
from brain.rules import RulesStore

app = typer.Typer(help="Company Brain Mini CLI for Musti Musik.", no_args_is_help=True)


@app.command()
def ask(
    question: str = typer.Argument(..., help="Question to ask in Indonesian."),
    profile: str | None = typer.Option(None, "--profile", help="Model profile from models.yaml."),
    as_of: str | None = typer.Option(None, "--as-of", help="Effective date YYYY-MM-DD."),
) -> None:
    """Ask one question and print the structured Answer JSON."""
    cfg = load_config()
    rules = RulesStore(cfg.data_dir / "rules.yaml", cfg.state_dir / "rules.overlay.yaml")
    llm = ModelClient(cfg, max_wait_s=65.0)
    try:
        agent = BrainAgent(cfg, llm, rules)
        resp = agent.ask(question, as_of=as_of, profile_id=profile)
    finally:
        llm.close()
    typer.echo(json.dumps(resp.model_dump(mode="json"), indent=2, ensure_ascii=False))


@app.command()
def serve(
    host: str = typer.Option("127.0.0.1", help="Bind host."),
    port: int = typer.Option(8000, help="Bind port."),
) -> None:
    """Run the FastAPI server."""
    uvicorn.run("brain.api:app", host=host, port=port, reload=False)


if __name__ == "__main__":
    app()
