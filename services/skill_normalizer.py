from __future__ import annotations

import json
import re

from openai import AzureOpenAI

from models.schemas import Skill
from utils.config import get_settings
from utils.logger import get_logger

logger = get_logger(__name__)

SYSTEM_PROMPT = """\
You are an expert at assessing professional skill proficiency levels for cloud and IT certifications.

Given a list of skill names from a certification exam, enrich each skill with structured metadata.

IMPORTANT: Preserve each skill_name exactly as provided — do NOT rename, rephrase, or shorten it.
The skill_name in your output must be an exact copy of the input name.

PROFICIENCY LEVELS:
- novice: fundamental awareness only
- basic_competency: can perform with guidance
- intermediate: works independently on standard tasks
- proficient: handles complex scenarios, can mentor others
- advanced: expert-level mastery, defines best practices

SCORING GUIDANCE:
- Associate-level certifications: levels 3–5, scores 0.30–0.55
- Professional-level certifications: levels 5–7, scores 0.55–0.75
- Expert / Specialty certifications: levels 7–10, scores 0.75–1.00

Return ONLY valid JSON in this exact format — no extra text, no markdown fences:
{
  "enriched_skills": [
    {
      "skill_name": "Skill Name",
      "proficiency": "intermediate",
      "score": 0.50,
      "level": 5,
      "explanation": "Why this proficiency level was assigned",
      "description": "What this skill involves in practice",
      "domain": "Cloud Infrastructure",
      "topic": "Storage Management"
    }
  ]
}
"""


def _strip_code_fences(text: str) -> str:
    text = re.sub(r"^```[a-zA-Z]*\n?", "", text.strip())
    text = re.sub(r"\n?```$", "", text)
    return text.strip()


_CHUNK_SIZE = 25  # max skills per API call to avoid output token truncation


def _normalise_chunk(
    chunk: list[str],
    sample_json: str,
    client: AzureOpenAI,
    deployment: str,
) -> list[Skill]:
    """Enrich a single chunk of skill names. Returns list of Skill objects."""
    skills_list = json.dumps(chunk, indent=2)
    user_content = (
        f"Skills to enrich:\n{skills_list}\n\n"
        f"Canonical skills format reference (do not copy values, only use for structure):\n{sample_json}"
    )
    response = client.chat.completions.create(
        model=deployment,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_content},
        ],
        response_format={"type": "json_object"},
        temperature=0.2,
        max_tokens=4096,
    )
    raw = _strip_code_fences(response.choices[0].message.content or "")
    data = json.loads(raw)
    enriched = data.get("enriched_skills", [])
    skills: list[Skill] = []
    for item in enriched:
        if isinstance(item, dict):
            try:
                item["source"] = "blob"
                skills.append(Skill(**item))
            except Exception as exc:
                logger.warning("Agent 2: skipping malformed skill object %s — %s", item, exc)
    return skills


def normalise_skills(
    raw_skill_names: list[str],
    canonical_sample: list[Skill],
) -> list[Skill]:
    """Call Azure OpenAI GPT-4o (Agent 2) to enrich raw skill names into full Skill objects.

    Skills are processed in chunks of _CHUNK_SIZE to prevent output token truncation
    when Agent 1 extracts a large number of skills.

    Args:
        raw_skill_names: Skill name strings produced by Agent 1.
        canonical_sample: A sample of canonical skills shown as format reference only.

    Returns:
        List of enriched Skill objects tagged source="blob", or empty list on failure.
    """
    if not raw_skill_names:
        return []

    settings = get_settings()
    client = AzureOpenAI(
        azure_endpoint=settings.azure_openai_endpoint,
        api_key=settings.azure_openai_api_key,
        api_version=settings.azure_openai_api_version,
    )
    sample_json = json.dumps(
        [s.model_dump(exclude={"source"}) for s in canonical_sample[:3]], indent=2
    )

    # Split into chunks to avoid truncated JSON responses
    chunks = [
        raw_skill_names[i: i + _CHUNK_SIZE]
        for i in range(0, len(raw_skill_names), _CHUNK_SIZE)
    ]
    logger.info("Agent 2: enriching %d skills in %d chunk(s)", len(raw_skill_names), len(chunks))

    all_skills: list[Skill] = []
    for idx, chunk in enumerate(chunks, start=1):
        try:
            skills = _normalise_chunk(chunk, sample_json, client, settings.azure_openai_deployment)
            all_skills.extend(skills)
            logger.info("Agent 2: chunk %d/%d — enriched %d skills", idx, len(chunks), len(skills))
        except json.JSONDecodeError as exc:
            logger.error("Agent 2 JSON parse failed on chunk %d: %s", idx, exc)
        except Exception as exc:
            logger.error("Agent 2 call failed on chunk %d: %s", idx, exc)

    return all_skills
