"""Typer CLI entry point for Company Brain Mini."""

from __future__ import annotations

import typer
import uvicorn

app = typer.Typer(help="Company Brain Mini CLI for Musti Musik.")


@app.command()
def serve(
    host: str = typer.Option("127.0.0.1", help="Bind host."),
    port: int = typer.Option(8000, help="Bind port."),
) -> None:
    """Run the FastAPI server."""
    uvicorn.run("brain.api:app", host=host, port=port, reload=False)


if __name__ == "__main__":
    app()
