from __future__ import annotations

import json
import re

from models.schemas import (
    CertificationReport,
    ComparisonResult,
    IncorrectDataReason,
    ValidationResult,
    WhatNeedsToBeCorreected,
)
from utils.config import get_settings
from utils.logger import get_logger

logger = get_logger(__name__)

SYSTEM_PROMPT = """\
You are an expert certification skills analyst.

Given a comparison of canonical (ground-truth) skills vs AI-extracted blob skills for a
certification, produce a structured validation report.

You will receive:
- same_skills: skills present in both sets (correct extractions)
- missing_skills: skills in canonical but NOT in blob (AI missed these)
- extra_skills: skills in blob but NOT in canonical (AI over-inferred these)

Note: correct_percentage and incorrect_percentage are computed externally — do NOT include
them in your response.

Return ONLY valid JSON in this exact format — no extra text, no markdown fences:
{
  "incorrect_data_reason": {
    "summary": "<1-2 sentence summary of alignment quality>",
    "what_is_wrong": "<specific description of gaps and over-extractions>",
    "root_cause": "<why the AI likely made these errors>",
    "what_needs_to_be_corrected": {
      "missing_skills_to_add": ["skill1", "skill2"],
      "skills_to_reconsider_or_remove": ["skill3"]
    }
  },
  "human_validation_note": "<actionable recommendation for a human reviewer>"
}
"""


def _strip_code_fences(text: str) -> str:
    text = re.sub(r"^```[a-zA-Z]*\n?", "", text.strip())
    text = re.sub(r"\n?```$", "", text)
    return text.strip()


def _compute_percentages(comparison: ComparisonResult) -> tuple[float, float]:
    canonical_count = len(comparison.canonical_skills)
    same_count = len(comparison.same_skills)
    correct = round((same_count / canonical_count * 100) if canonical_count else 0.0, 1)
    return correct, round(100.0 - correct, 1)


def _fallback_report(
    comparison: ComparisonResult, correct_pct: float, incorrect_pct: float
) -> CertificationReport:
    """Return a safe default report when Agent 3 fails completely."""
    return CertificationReport(
        certification=comparison.certificate_name,
        canonical_skills=[s.skill_name for s in comparison.canonical_skills],
        canonical_skills_detail=comparison.canonical_skills,
        blob_skills=[s.skill_name for s in comparison.blob_skills],
        blob_skills_detail=comparison.blob_skills,
        same_skills=comparison.same_skills,
        missing_skills=comparison.missing_skills,
        extra_skills=comparison.extra_skills,
        validation_result=ValidationResult(
            correct_percentage=correct_pct,
            incorrect_percentage=incorrect_pct,
        ),
        incorrect_data_reason=IncorrectDataReason(
            summary="Automated analysis unavailable.",
            what_is_wrong="Agent 3 failed to produce a valid report.",
            root_cause="JSON parsing or API error occurred during report generation.",
            what_needs_to_be_corrected=WhatNeedsToBeCorreected(
                missing_skills_to_add=comparison.missing_skills,
                skills_to_reconsider_or_remove=comparison.extra_skills,
            ),
        ),
        human_validation_note="Manual review required — automated report generation failed.",
    )


def _parse_report_json(raw: str, comparison: ComparisonResult) -> CertificationReport:
    """Parse Agent 3 JSON response into a CertificationReport.

    Falls back to _fallback_report if the JSON is missing or malformed.
    """
    correct_pct, incorrect_pct = _compute_percentages(comparison)
    try:
        data = json.loads(_strip_code_fences(raw))
        idr = data.get("incorrect_data_reason", {})
        wntbc = idr.get("what_needs_to_be_corrected", {})

        return CertificationReport(
            certification=comparison.certificate_name,
            canonical_skills=[s.skill_name for s in comparison.canonical_skills],
            canonical_skills_detail=comparison.canonical_skills,
            blob_skills=[s.skill_name for s in comparison.blob_skills],
            blob_skills_detail=comparison.blob_skills,
            same_skills=comparison.same_skills,
            missing_skills=comparison.missing_skills,
            extra_skills=comparison.extra_skills,
            validation_result=ValidationResult(
                correct_percentage=correct_pct,    # always use formula, never Agent 3's value
                incorrect_percentage=incorrect_pct,
            ),
            incorrect_data_reason=IncorrectDataReason(
                summary=idr.get("summary", ""),
                what_is_wrong=idr.get("what_is_wrong", ""),
                root_cause=idr.get("root_cause", ""),
                what_needs_to_be_corrected=WhatNeedsToBeCorreected(
                    missing_skills_to_add=wntbc.get(
                        "missing_skills_to_add", comparison.missing_skills
                    ),
                    skills_to_reconsider_or_remove=wntbc.get(
                        "skills_to_reconsider_or_remove", comparison.extra_skills
                    ),
                ),
            ),
            human_validation_note=data.get("human_validation_note", ""),
        )
    except Exception as exc:
        logger.error(
            "Failed to parse Agent 3 JSON for %s: %s", comparison.certificate_name, exc
        )
        return _fallback_report(comparison, correct_pct, incorrect_pct)


def _call_claude(user_prompt: str, settings) -> str:
    """Call Anthropic claude-sonnet-4-6 and return the raw text response."""
    import anthropic

    client = anthropic.Anthropic(api_key=settings.anthropic_api_key)
    message = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=4096,
        system=SYSTEM_PROMPT,
        messages=[{"role": "user", "content": user_prompt}],
        temperature=0.2,
    )
    return message.content[0].text


def _call_azure_openai(user_prompt: str, settings) -> str:
    """Call Azure OpenAI GPT-4o and return the raw text response."""
    from openai import AzureOpenAI

    client = AzureOpenAI(
        azure_endpoint=settings.azure_openai_endpoint,
        api_key=settings.azure_openai_api_key,
        api_version=settings.azure_openai_api_version,
    )
    response = client.chat.completions.create(
        model=settings.azure_openai_deployment,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
        response_format={"type": "json_object"},
        temperature=0.2,
    )
    return response.choices[0].message.content or ""


def generate_validation_report(comparison: ComparisonResult) -> CertificationReport:
    """Generate a structured validation report using Agent 3.

    Tries Anthropic claude-sonnet-4-6 first. Falls back to Azure OpenAI GPT-4o
    if ANTHROPIC_API_KEY is not set or the Anthropic call fails.

    Args:
        comparison: Output of skill_comparator with same/missing/extra skill lists.

    Returns:
        CertificationReport with validation_result, incorrect_data_reason, and human note.
    """
    settings = get_settings()

    user_prompt = (
        f"Certification: {comparison.certificate_name}\n\n"
        f"same_skills (correct): {json.dumps(comparison.same_skills)}\n"
        f"missing_skills (in canonical, not in blob): {json.dumps(comparison.missing_skills)}\n"
        f"extra_skills (in blob, not in canonical): {json.dumps(comparison.extra_skills)}\n"
        f"Total canonical skills: {len(comparison.canonical_skills)}\n"
        f"Total blob skills: {len(comparison.blob_skills)}"
    )

    raw = ""

    if settings.anthropic_api_key:
        try:
            raw = _call_claude(user_prompt, settings)
            logger.info("Agent 3 used Anthropic Claude for %s", comparison.certificate_name)
        except Exception as exc:
            logger.warning(
                "Anthropic call failed for %s, falling back to Azure OpenAI: %s",
                comparison.certificate_name, exc,
            )

    if not raw:
        try:
            raw = _call_azure_openai(user_prompt, settings)
            logger.info("Agent 3 used Azure OpenAI for %s", comparison.certificate_name)
        except Exception as exc:
            logger.error(
                "Azure OpenAI fallback also failed for %s: %s",
                comparison.certificate_name, exc,
            )
            correct_pct, incorrect_pct = _compute_percentages(comparison)
            return _fallback_report(comparison, correct_pct, incorrect_pct)

    return _parse_report_json(raw, comparison)
