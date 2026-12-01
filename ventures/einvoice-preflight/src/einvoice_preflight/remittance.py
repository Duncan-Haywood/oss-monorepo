"""Offline remittance / payment-reference observations.

When a complete IBAN is present, a remittance reference is what the buyer
puts on the transfer so the seller can match the payment. Structured RF
values (ISO 11649) get a MOD-97 typo catch. This is not a bank lookup and
not a determination that a payment will be allocated. Findings never repeat
the reference.
"""

from __future__ import annotations

import re
from typing import Any

from .iban import looks_like_complete_iban


# SEPA unstructured remittance information is limited to 140 characters.
_UNSTRUCTURED_MAX = 140


def normalize_remittance(value: Any) -> str | None:
    """Uppercase and strip separators. Empty or non-text becomes None."""
    if not isinstance(value, str):
        return None
    compact = "".join(ch for ch in value.upper() if ch.isascii() and ch.isalnum())
    return compact or None


def looks_like_structured_rf(value: Any) -> bool:
    """True when the value is an ISO 11649 RF creditor reference shape."""
    compact = normalize_remittance(value)
    return compact is not None and _classify_rf(compact) in {"ok", "checksum"}


def inspect_payment_remittance(invoice: dict[str, Any]) -> list[dict[str, str]]:
    """Return INV-030 / INV-031 observations for an optional remittance."""
    payment = invoice.get("payment")
    if not isinstance(payment, dict):
        return []
    remittance = payment.get("remittance")
    missing = remittance in (None, "") or (isinstance(remittance, str) and not remittance.strip())
    if missing:
        if looks_like_complete_iban(payment.get("iban")):
            return [_finding(
                "INV-030",
                "Payment remittance reference is missing on an invoice that already names an IBAN.",
                "Add payment.remittance so the buyer can quote it on the transfer, or omit payment.iban.",
                "/payment/remittance",
            )]
        return []
    return _check_explicit(remittance, "/payment/remittance")


# Belgian structured communication (OGM/VCS): twelve digits written +++123/4567/89002+++ (or
# between ***), the last two the first ten modulo 97, 97 for a remainder of 0. Only the
# written-out forms are read; a bare run of twelve digits can be any reference. Mirrors
# remittance.mjs.
_OGM_DELIMITED = re.compile(r"^(?:\+{3}|\*{3})([\d\s/]*)(?:\+{3}|\*{3})$")
_OGM_SLASHED = re.compile(r"^\d{3}/\d{4}/\d{5}$")


def belgian_structured_check(first_ten: str) -> str | None:
    """The check digits ("01".."97") a Belgian structured communication's first ten digits need."""
    if not re.fullmatch(r"\d{10}", first_ten or ""):
        return None
    rest = int(first_ten) % 97
    return f"{97 if rest == 0 else rest:02d}"


def classify_belgian_structured(value: Any) -> str | None:
    """"ok", "checksum" or "length" for a written-out Belgian structured communication; None otherwise."""
    if not isinstance(value, str):
        return None
    v = value.strip()
    match = _OGM_DELIMITED.match(v)
    if match:
        digits = re.sub(r"\D", "", match.group(1))
    elif _OGM_SLASHED.match(v):
        digits = re.sub(r"\D", "", v)
    else:
        return None
    if len(digits) != 12:
        return "length"
    return "ok" if belgian_structured_check(digits[:10]) == digits[10:] else "checksum"


def _check_belgian_structured(value: str, path: str) -> list[dict[str, str]] | None:
    kind = classify_belgian_structured(value)
    if kind is None:
        return None
    if kind == "length":
        return [_finding(
            "INV-031",
            "Payment reference is written as a Belgian structured communication (+++…+++) but does not hold twelve digits.",
            "Write twelve digits as +++123/4567/89002+++ (ten digits, then the two check digits), or use an unstructured note without the +++ signs.",
            path,
        )]
    if kind == "checksum":
        digits = re.sub(r"\D", "", value)
        want = belgian_structured_check(digits[:10])
        return [_finding(
            "INV-031",
            f"Payment reference fails the Belgian structured communication check digits: the first ten digits need {want}, not {digits[10:]}.",
            "Correct the reference in your invoicing software (often a typo or a reference typed by hand). The last two digits are the first ten modulo 97, 97 when that is 0. This is a checksum typo check, not a bank lookup.",
            path,
        )]
    return []


def _check_explicit(value: Any, path: str) -> list[dict[str, str]]:
    if not isinstance(value, str) or not value.strip():
        return [_finding(
            "INV-031",
            "Payment remittance reference is empty or not text.",
            "Provide the remittance as text, or omit payment.remittance.",
            path,
        )]
    stripped = value.strip()
    if len(stripped) > _UNSTRUCTURED_MAX:
        return [_finding(
            "INV-031",
            "Payment remittance reference is longer than the usual 140-character transfer note.",
            "Shorten the remittance so a bank transfer can carry it, or omit payment.remittance.",
            path,
        )]
    compact = normalize_remittance(value)
    if compact is None:
        return [_finding(
            "INV-031",
            "Payment remittance reference is empty or not text.",
            "Provide the remittance as text, or omit payment.remittance.",
            path,
        )]
    belgian = _check_belgian_structured(stripped, path)
    if belgian is not None:
        return belgian
    if not compact.startswith("RF"):
        return []
    kind = _classify_rf(compact)
    if kind == "unknown":
        return [_finding(
            "INV-031",
            "Payment remittance reference is not a structured RF creditor reference.",
            "Use RF, two check digits, and up to 21 characters, or an unstructured note that does not start with RF.",
            path,
        )]
    if kind == "checksum" and not _mod97_ok(compact):
        return [_finding(
            "INV-031",
            "Payment remittance reference fails the published RF checksum.",
            "Correct the RF check digits. This is a checksum typo check, not a bank lookup.",
            path,
        )]
    return []


def _classify_rf(compact: str) -> str:
    # ISO 11649: RF + 2 digits + 1 to 21 alphanumeric characters.
    if not compact.startswith("RF") or len(compact) < 5 or len(compact) > 25:
        return "unknown"
    check, body = compact[2:4], compact[4:]
    if not check.isdigit() or not body.isalnum():
        return "unknown"
    return "checksum"


def _mod97_ok(compact: str) -> bool:
    rearranged = compact[4:] + compact[:4]
    numeric = "".join(str(int(char, 36)) for char in rearranged)
    return int(numeric) % 97 == 1


def _finding(rule: str, message: str, fix: str, path: str) -> dict[str, str]:
    return {"rule": rule, "message": message, "fix": fix, "path": path}
