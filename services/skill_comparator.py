from __future__ import annotations

from difflib import SequenceMatcher

from models.schemas import ComparisonResult, Skill
from utils.logger import get_logger

logger = get_logger(__name__)

# Minimum SequenceMatcher ratio to count as a fuzzy match (0–1).
_FUZZY_THRESHOLD = 0.80


def _normalise(name: str) -> str:
    return name.strip().lower()


def _tokens(name: str) -> set[str]:
    return set(_normalise(name).split())


def _fuzzy_match(canonical_key: str, blob_key: str) -> bool:
    """Return True if the two normalised skill names are close enough to be the same.

    Two conditions — either one triggers a match:
    1. SequenceMatcher ratio ≥ _FUZZY_THRESHOLD (catches near-identical strings).
    2. Token containment: every word in the shorter name appears in the longer one,
       but only when the shorter name has ≥ 2 tokens to prevent single-word false
       positives (e.g. "IT" falsely matching "IT Service Management").
    """
    ratio = SequenceMatcher(None, canonical_key, blob_key).ratio()
    if ratio >= _FUZZY_THRESHOLD:
        return True

    c_tokens = _tokens(canonical_key)
    b_tokens = _tokens(blob_key)
    shorter, longer = (c_tokens, b_tokens) if len(c_tokens) <= len(b_tokens) else (b_tokens, c_tokens)
    if len(shorter) >= 2 and shorter.issubset(longer):
        return True

    return False


def compare_skills(
    certificate_name: str,
    canonical_skills: list[Skill],
    blob_skills: list[Skill],
) -> ComparisonResult:
    """Compare canonical (ground-truth) and blob (AI-extracted) skill lists.

    Uses a two-pass strategy:
    - Pass 1: exact match (case-insensitive, whitespace-normalised).
    - Pass 2: fuzzy match for remaining unmatched skills via SequenceMatcher
      ratio ≥ 0.80 or full token containment (e.g. "Value Chain" matches
      "Value Chain Activities").

    Output skill name strings always preserve canonical casing.

    Args:
        certificate_name: Used for logging and the ComparisonResult label.
        canonical_skills: Ground-truth skills from the Excel input.
        blob_skills: AI-extracted and enriched skills from Steps 3–4.

    Returns:
        ComparisonResult with same_skills, missing_skills, and extra_skills lists.
    """
    canonical_skills = canonical_skills or []
    blob_skills = blob_skills or []

    if not canonical_skills:
        logger.warning("%s — canonical skill list is empty; correct_percentage will be 0", certificate_name)
    if not blob_skills:
        logger.warning("%s — blob skill list is empty; all canonical skills will be missing", certificate_name)

    canonical_map: dict[str, str] = {}
    for s in canonical_skills:
        key = _normalise(s.skill_name)
        if key in canonical_map:
            logger.warning('%s — duplicate canonical skill after normalisation: "%s" — keeping first', certificate_name, s.skill_name)
        else:
            canonical_map[key] = s.skill_name

    blob_map: dict[str, str] = {
        _normalise(s.skill_name): s.skill_name for s in blob_skills
    }

    canonical_keys = set(canonical_map)
    blob_keys = set(blob_map)

    # Pass 1 — exact match
    exact_matches = canonical_keys & blob_keys
    unmatched_canonical = canonical_keys - exact_matches
    unmatched_blob = blob_keys - exact_matches

    # Pass 2 — fuzzy match on what's left
    fuzzy_matches: list[tuple[str, str]] = []  # (canonical_key, blob_key)
    consumed_blob: set[str] = set()

    for c_key in sorted(unmatched_canonical):
        for b_key in sorted(unmatched_blob):
            if b_key in consumed_blob:
                continue
            if _fuzzy_match(c_key, b_key):
                fuzzy_matches.append((c_key, b_key))
                consumed_blob.add(b_key)
                logger.info(
                    '%s — fuzzy match: "%s" ↔ "%s"',
                    certificate_name, canonical_map[c_key], blob_map[b_key],
                )
                break

    fuzzy_canonical_matched = {c_key for c_key, _ in fuzzy_matches}

    same_skills = [canonical_map[k] for k in sorted(exact_matches | fuzzy_canonical_matched)]
    missing_skills = [
        canonical_map[k]
        for k in sorted(unmatched_canonical - fuzzy_canonical_matched)
    ]
    extra_skills = [
        blob_map[k]
        for k in sorted(unmatched_blob - consumed_blob)
    ]

    logger.info(
        "%s — exact: %d | fuzzy: %d | missing: %d | extra: %d",
        certificate_name, len(exact_matches), len(fuzzy_matches),
        len(missing_skills), len(extra_skills),
    )

    return ComparisonResult(
        certificate_name=certificate_name,
        canonical_skills=canonical_skills,
        blob_skills=blob_skills,
        same_skills=same_skills,
        missing_skills=missing_skills,
        extra_skills=extra_skills,
    )
