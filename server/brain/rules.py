"""Versioned company rules store with seed + overlay and as_of resolution (SPEC 3.5)."""

from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import Any

import yaml

from brain.state import FileStore, StateStore


def _to_iso(value: Any) -> str:
    if isinstance(value, date):
        return value.isoformat()
    return str(value).strip()


class RulesStore:
    """Reads seed rules from data/rules.yaml and merges approved overlay versions via StateStore."""

    def __init__(
        self,
        seed_path: Path,
        overlay_path: Path | None = None,
        *,
        state_store: StateStore | None = None,
        overlay_key: str = "rules.overlay.yaml",
    ) -> None:
        self.seed_path = seed_path
        if state_store is not None:
            self.state_store: StateStore = state_store
            self.overlay_key = overlay_key
        elif overlay_path is not None:
            self.state_store = FileStore(overlay_path.parent)
            self.overlay_key = overlay_path.name
        else:
            raise ValueError("Provide either overlay_path or state_store.")

    def _load_seed(self) -> list[dict[str, Any]]:
        raw = yaml.safe_load(self.seed_path.read_text(encoding="utf-8")) or {}
        rules: list[dict[str, Any]] = []
        for item in raw.get("rules", []):
            versions = [
                {
                    "effective_from": _to_iso(v["effective_from"]),
                    "status": str(v["status"]),
                    "text": str(v["text"]),
                }
                for v in item.get("versions", [])
            ]
            rules.append(
                {
                    "id": str(item["id"]),
                    "source": str(item["source"]),
                    "date": _to_iso(item["date"]),
                    "domain": str(item["domain"]),
                    "supersedes": [str(s) for s in item.get("supersedes", [])],
                    "versions": versions,
                }
            )
        return rules

    def _load_overlay(self) -> dict[str, Any]:
        content = self.state_store.get(self.overlay_key)
        if not content:
            return {"appended_versions": {}, "added_rules": []}
        raw = yaml.safe_load(content) or {}
        return {
            "appended_versions": raw.get("appended_versions", {}) or {},
            "added_rules": raw.get("added_rules", []) or [],
        }

    def _save_overlay(self, overlay: dict[str, Any]) -> None:
        self.state_store.put(
            self.overlay_key,
            yaml.safe_dump(overlay, sort_keys=False, allow_unicode=True),
        )

    def raw_overlay_text(self) -> str | None:
        return self.state_store.get(self.overlay_key)

    def load_all_raw(self) -> list[dict[str, Any]]:
        """Return seed rules merged with overlay versions and added rules."""
        rules = self._load_seed()
        overlay = self._load_overlay()
        by_id = {r["id"]: r for r in rules}

        for added in overlay["added_rules"]:
            rid = str(added["id"])
            if rid not in by_id:
                rule_entry = {
                    "id": rid,
                    "source": str(added.get("source", "Usulan Chat")),
                    "date": _to_iso(added.get("date", added["versions"][0]["effective_from"])),
                    "domain": str(added.get("domain", "general")),
                    "supersedes": [str(s) for s in added.get("supersedes", [])],
                    "versions": [
                        {
                            **v,
                            "effective_from": _to_iso(v["effective_from"]),
                            "status": str(v["status"]),
                            "text": str(v["text"]),
                        }
                        for v in added.get("versions", [])
                    ],
                }
                rules.append(rule_entry)
                by_id[rid] = rule_entry
        for rule_id, extra_versions in overlay["appended_versions"].items():
            if rule_id in by_id:
                by_id[rule_id]["versions"].extend(
                    {
                        **v,
                        "effective_from": _to_iso(v["effective_from"]),
                        "status": str(v["status"]),
                        "text": str(v["text"]),
                    }
                    for v in extra_versions
                )

        return rules

    def get_rules(self, as_of: str) -> list[dict[str, Any]]:
        """Resolve all rules as of YYYY-MM-DD, matching docs/fixtures/rules.json."""
        as_of_iso = _to_iso(as_of)
        raw_rules = self.load_all_raw()

        resolved: list[dict[str, Any]] = []
        active_supersedes: dict[str, list[str]] = {}

        for rule in raw_rules:
            # Stable sort by effective_from preserves append order on same date.
            versions = sorted(rule["versions"], key=lambda v: v["effective_from"])
            applicable = [v for v in versions if v["effective_from"] <= as_of_iso]
            upcoming = [v for v in versions if v["effective_from"] > as_of_iso]

            if applicable:
                eff = applicable[-1]
            else:
                eff = {
                    "effective_from": versions[0]["effective_from"],
                    "status": "not_yet_effective",
                    "text": versions[0]["text"],
                }

            if eff["status"] == "active":
                for target_id in rule["supersedes"]:
                    active_supersedes.setdefault(target_id, []).append(rule["id"])

            entry: dict[str, Any] = {
                "id": rule["id"],
                "source": rule["source"],
                "date": rule["date"],
                "domain": rule["domain"],
                "text": eff["text"],
                "status": eff["status"],
                "effective_from": eff["effective_from"],
                "supersedes": list(rule["supersedes"]),
                "versions": versions,
            }
            if upcoming:
                entry["_upcoming"] = upcoming
            resolved.append(entry)

        output: list[dict[str, Any]] = []
        for entry in resolved:
            upcoming = entry.pop("_upcoming", [])
            annotations: list[str] = []
            if entry["id"] in active_supersedes:
                sup_by = ", ".join(active_supersedes[entry["id"]])
                annotations.append(f"digantikan oleh {sup_by}")
            if entry["status"] == "on_hold":
                annotations.append(f"on_hold sejak {entry['effective_from']}")
            elif entry["status"] == "retired":
                annotations.append(f"retired sejak {entry['effective_from']}")
            elif entry["status"] == "not_yet_effective":
                annotations.append(f"belum berlaku sebelum {entry['effective_from']}")
            if upcoming:
                nxt = upcoming[0]
                annotations.append(f"perubahan mulai {nxt['effective_from']}")

            if annotations:
                entry["annotation"] = "; ".join(annotations)
            output.append(entry)

        return output

    def get_rule(self, rule_id: str, as_of: str) -> dict[str, Any] | None:
        rid = rule_id.strip().upper()
        for rule in self.get_rules(as_of):
            if rule["id"] == rid:
                return rule
        return None

    def format_for_prompt(self, as_of: str) -> str:
        """Render compact one-line-per-rule context for the model (SPEC 3.5)."""
        as_of_iso = _to_iso(as_of)
        rules = self.get_rules(as_of_iso)
        lines: list[str] = []
        for r in rules:
            tags: list[str] = []
            ann = r.get("annotation", "")
            if "digantikan oleh" in ann:
                tags.append(f"TIDAK BERLAKU: {ann.split(';')[0].strip()}")
            if r["status"] in {"on_hold", "retired", "not_yet_effective"}:
                tags.append(f"TIDAK BERLAKU: {r['status']} sejak {r['effective_from']}")

            upcoming = [v for v in r["versions"] if v["effective_from"] > as_of_iso]
            for nxt in upcoming:
                if nxt["status"] == "active":
                    tags.append(
                        f"PERUBAHAN MENDATANG mulai {nxt['effective_from']}: {nxt['text']}"
                    )
                else:
                    tags.append(
                        f"PERUBAHAN MENDATANG mulai {nxt['effective_from']}: status={nxt['status']}"
                    )

            base = f"{r['id']}|{r['source']}|{r['effective_from']}|{r['text']}"
            if tags:
                base += " " + " ".join(f"[{t}]" for t in tags)
            lines.append(base)
        return "\n".join(lines)

    def append_version(
        self,
        rule_id: str,
        *,
        effective_from: str,
        status: str,
        text: str | None = None,
        decided_by: str | None = None,
        decided_at: str | None = None,
        proposal_id: str | None = None,
    ) -> dict[str, Any]:
        """Append a new version for an existing rule into rules.overlay.yaml."""
        rid = rule_id.strip().upper()
        raw_rules = {r["id"]: r for r in self.load_all_raw()}
        if rid not in raw_rules:
            raise KeyError(f"Rule not found: {rid}")

        latest_text = raw_rules[rid]["versions"][-1]["text"]
        new_version = {
            "effective_from": _to_iso(effective_from),
            "status": status,
            "text": text if text is not None else latest_text,
        }
        new_version.update({
            key: value for key, value in {
                "decided_by": decided_by, "decided_at": decided_at, "proposal_id": proposal_id,
            }.items() if value is not None
        })
        overlay = self._load_overlay()
        overlay["appended_versions"].setdefault(rid, []).append(new_version)
        self._save_overlay(overlay)
        return new_version

    def add_rule(
        self,
        rule_id: str,
        *,
        source: str,
        domain: str,
        effective_from: str,
        text: str,
        status: str = "active",
        decided_by: str | None = None,
        decided_at: str | None = None,
        proposal_id: str | None = None,
    ) -> dict[str, Any]:
        """Add a brand-new rule into rules.overlay.yaml."""
        rid = rule_id.strip().upper()
        iso = _to_iso(effective_from)
        new_rule = {
            "id": rid,
            "source": source,
            "date": iso,
            "domain": domain,
            "supersedes": [],
            "versions": [{"effective_from": iso, "status": status, "text": text}],
        }
        new_rule["versions"][0].update({
            key: value for key, value in {
                "decided_by": decided_by, "decided_at": decided_at, "proposal_id": proposal_id,
            }.items() if value is not None
        })
        overlay = self._load_overlay()
        overlay["added_rules"].append(new_rule)
        self._save_overlay(overlay)
        return new_rule

    def reset_overlay(self) -> None:
        """Delete the overlay entry so the store returns to seed state."""
        self.state_store.delete(self.overlay_key)
