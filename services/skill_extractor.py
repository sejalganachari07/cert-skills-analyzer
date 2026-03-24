from __future__ import annotations

import json
import re

from openai import AzureOpenAI

from utils.config import get_settings
from utils.logger import get_logger

logger = get_logger(__name__)

SYSTEM_PROMPT = """\
You are an expert at extracting professional skills from certification exam guides.

Your task: read the provided exam guide content and extract a list of real, resume-worthy
professional skills that a candidate would demonstrate by earning this certification.

INCLUDE:
- Service-specific skills (e.g. "AWS Backup", "Azure AD B2C", "RDS Proxy")
- Operational capabilities (e.g. "High Availability Design", "Cost Allocation Tags")
- Domain-specific knowledge areas (e.g. "Database Migration", "Network Security Groups")

EXCLUDE:
- Vendor or brand names alone (e.g. "Amazon", "Microsoft", "Google")
- Single-word generic verbs (e.g. "Configure", "Deploy", "Manage", "Monitor")
- Exam logistics (e.g. "exam format", "passing score", "number of questions")
- Platform or tool names used only to take the exam
- Duplicates

NORMALIZATION:
- Title Case for every skill
- 2–3 words per skill name — shorten longer phrases to their essential noun + modifier (e.g. "High Velocity IT Environments" → "High Velocity IT", "Service Level Management" → "Service Management")
- No duplicate entries

Return ONLY valid JSON in this exact format — no extra text, no markdown fences:
{
  "certificate_name": "<name>",
  "extracted_skills": ["Skill One", "Skill Two"]
}
"""


def _strip_code_fences(text: str) -> str:
    text = re.sub(r"^```[a-zA-Z]*\n?", "", text.strip())
    text = re.sub(r"\n?```$", "", text)
    return text.strip()


def extract_skills(
    certificate_name: str,
    exam_guide_markdown: str,
    cert_page_text: str,
) -> list[str]:
    """Call Azure OpenAI GPT-4o (Agent 1) to extract skill names from exam guide content.

    Args:
        certificate_name: Full name of the certification.
        exam_guide_markdown: Azure DI Markdown output of the exam guide PDF (capped upstream).
        cert_page_text: Stripped plain text from the certification landing page.

    Returns:
        List of raw skill name strings, or empty list on failure.
    """
    settings = get_settings()
    client = AzureOpenAI(
        azure_endpoint=settings.azure_openai_endpoint,
        api_key=settings.azure_openai_api_key,
        api_version=settings.azure_openai_api_version,
    )

    user_content = (
        f"Certification: {certificate_name}\n\n"
        f"--- EXAM GUIDE (Markdown) ---\n{exam_guide_markdown}\n\n"
        f"--- CERTIFICATION PAGE CONTEXT ---\n{cert_page_text}"
    )

    try:
        response = client.chat.completions.create(
            model=settings.azure_openai_deployment,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_content},
            ],
            response_format={"type": "json_object"},
            temperature=0.1,
            max_tokens=2048,
        )
        raw = response.choices[0].message.content or ""
        raw = _strip_code_fences(raw)
        data = json.loads(raw)
        skills = data.get("extracted_skills", [])
        if not isinstance(skills, list):
            logger.warning("Agent 1 returned non-list extracted_skills for %s", certificate_name)
            return []
        return [str(s) for s in skills]
    except json.JSONDecodeError as exc:
        logger.error("Agent 1 JSON parse failed for %s: %s", certificate_name, exc)
        return []
    except Exception as exc:
        logger.error("Agent 1 call failed for %s: %s", certificate_name, exc)
        return []
