"""Privacy and phone masking utilities (K19)."""

from __future__ import annotations

import re
from typing import Any

# Matches Indonesian/international phone-like digit runs (with optional +, spaces, dashes)
# of 9 to 15 digits total, starting with 0, 62, or +62.
_PHONE_RE = re.compile(r"(?<!\d)(?:\+?62|0)(?:[\s\-]?\d){8,14}(?!\d)")


def normalize_phone(raw: str) -> str:
    """Keep digits only; replace leading 62 with 0."""
    digits = "".join(ch for ch in raw if ch.isdigit())
    if digits.startswith("62"):
        digits = "0" + digits[2:]
    return digits


def mask_phone(phone: str) -> str:
    """Mask a normalised phone to the K19 form 0812****0109."""
    digits = normalize_phone(phone)
    if len(digits) <= 4:
        return "*" * len(digits)
    if len(digits) <= 8:
        return "*" * (len(digits) - 4) + digits[-4:]
    return f"{digits[:4]}****{digits[-4:]}"


def mask_raw_phone(raw: str) -> str:
    """Mask every digit in a raw phone string except the last 4, preserving separators."""
    digit_indices = [i for i, ch in enumerate(raw) if ch.isdigit()]
    if len(digit_indices) <= 4:
        return "".join("*" if ch.isdigit() else ch for ch in raw)
    keep = set(digit_indices[-4:])
    return "".join(
        "*" if (ch.isdigit() and i not in keep) else ch
        for i, ch in enumerate(raw)
    )


def mask_phones_in_text(text: str) -> str:
    """Replace any unmasked phone numbers in free text with their masked form."""
    def _replace(match: re.Match[str]) -> str:
        token = match.group(0)
        digits = "".join(ch for ch in token if ch.isdigit())
        if len(digits) < 9:
            return token
        return mask_phone(token)

    return _PHONE_RE.sub(_replace, text)


def mask_phones_in_obj(obj: Any) -> Any:
    """Recursively mask any full phone numbers in JSON-like structures."""
    if isinstance(obj, str):
        return mask_phones_in_text(obj)
    if isinstance(obj, list):
        return [mask_phones_in_obj(item) for item in obj]
    if isinstance(obj, dict):
        return {k: mask_phones_in_obj(v) for k, v in obj.items()}
    return obj


def redact_secrets(text: str, secrets: list[str] | None = None) -> str:
    """Redact API keys (gsk_... or explicit secret values) from text."""
    out = re.sub(r"gsk_[A-Za-z0-9_\-]+", "[REDACTED_KEY]", text)
    if secrets:
        for secret in secrets:
            if secret:
                out = out.replace(secret, "[REDACTED_KEY]")
    return out
