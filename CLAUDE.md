# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Purpose

FastAPI application that validates AI-extracted certification skills against canonical ground-truth skills. Accepts an `.xlsx` file, runs each certification through a 6-step AI pipeline, and returns a structured JSON gap analysis report.

---

## Commands

```bash
# Setup
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill in keys

# Run
uvicorn main:app --reload --port 8000
# Swagger UI → http://localhost:8000/docs

# Test a single certification without the API (create as quick_test.py)
import asyncio
from models.schemas import ExcelRow
from services.pipeline import process_single_certification
asyncio.run(process_single_certification(row))
```

---

## Architecture

### Pipeline Flow

```
Excel (.xlsx)
  └─ Step 1: excel_parser.py       → list[ExcelRow]
       └─ Step 2: document_parser.py  → Markdown string (Azure DI) + cert page HTML
            └─ Step 3: skill_extractor.py  → list[str]  (Agent 1: GPT-4o)
                 └─ Step 4: skill_normalizer.py → list[Skill]  (Agent 2: GPT-4o)
                      └─ Step 5: skill_comparator.py → ComparisonResult  (pure Python)
                           └─ Step 6: validation_reporter.py → CertificationReport  (Agent 3: Claude / GPT-4o)
```

`services/pipeline.py` is the async orchestrator that runs Steps 2–6 per row with `asyncio.Semaphore(3)` for concurrent processing.

### Key Design Decisions

- **Azure Document Intelligence** (`prebuilt-layout` → Markdown): exam guide PDFs contain weighted domain tables that collapse to garbled text without it. Azure DI preserves table structure.
- **Agent 3 model selection**: tries `claude-sonnet-4-6` (Anthropic) first; automatically falls back to Azure OpenAI GPT-4o if `ANTHROPIC_API_KEY` is absent.
- **Fault-tolerant per row**: a failed PDF fetch, Azure DI error, or malformed AI response never blocks other rows — each step has safe empty defaults.

### Pydantic Models (`models/schemas.py`)

Single source of truth — never bypass with raw dicts.

| Model | Purpose |
|---|---|
| `ExcelRow` | One parsed input row |
| `Skill` | Shared format for canonical and blob skills |
| `ComparisonResult` | same / missing / extra skill lists |
| `ValidationResult` | correct_percentage + incorrect_percentage |
| `IncorrectDataReason` | summary, what_is_wrong, root_cause, corrections |
| `WhatNeedsToBeCorreected` | missing_skills_to_add + skills_to_reconsider_or_remove |
| `CertificationReport` | Complete report for one certification |
| `PipelineResponse` | Top-level API response wrapping `list[CertificationReport]` |

### Excel Input Columns

`certificate_name`, `certificate_url`, `exam_resource_url` (plain string or JSON array `["url"]`), `canonical_skills_json` (JSON array), `blob_skills_json` (optional JSON array).

---

## Coding Conventions

### All files
- `from __future__ import annotations` at top of every file
- Use `get_logger(__name__)` from `utils/logger.py` — never `print()`
- Use `get_settings()` from `utils/config.py` — never `os.environ` directly

### AI Agent calls
- `temperature=0.1` for extraction (deterministic), `temperature=0.2` for enrichment/generation
- Always strip markdown code fences before `json.loads()`
- Log warnings when content is capped; log errors and return safe defaults on JSON parse failure

### Async
- All I/O in pipeline steps must be awaitable; comparator and JSON parsing are synchronous
- `asyncio.Semaphore(3)` for concurrent certification processing in `pipeline.py`

---

## Common Modifications

**Add a field to the output report:**
1. Add to the relevant model in `models/schemas.py`
2. Update the system prompt in `validation_reporter.py`
3. Extract the new field in `generate_validation_report()`
4. Update `CertificationReport` constructor

**Add a new Excel column:**
1. Add field to `ExcelRow` in `models/schemas.py`
2. Parse in `excel_parser.py` via `get(column_name)`
3. Thread through `pipeline.py` to the target service

**Adjust extraction rules:** Edit `SYSTEM_PROMPT` in `skill_extractor.py` (INCLUDE / EXCLUDE / NORMALIZATION sections).

**Adjust enrichment scoring:** Edit `SCORING GUIDANCE` in `skill_normalizer.py` (Associate = levels 3–5, Professional = 5–7, Expert/Specialty = 7–10).

**Change AI model:** For Agents 1 & 2 edit `_get_client()` in the respective service; for Agent 3 edit `_call_claude()` or `_call_azure_openai()` in `validation_reporter.py`.

---

## Environment Variables

```env
AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT=https://<resource>.cognitiveservices.azure.com/
AZURE_DOCUMENT_INTELLIGENCE_KEY=<key>

AZURE_OPENAI_ENDPOINT=https://<resource>.openai.azure.com/
AZURE_OPENAI_API_KEY=<key>
AZURE_OPENAI_DEPLOYMENT=gpt-4o
AZURE_OPENAI_API_VERSION=2024-02-01

ANTHROPIC_API_KEY=<key>   # optional — enables Claude for Step 6
```

---

## Scoring Reference

| Correct % | Meaning |
|---|---|
| ≥ 80% | Fully Aligned — AI extraction reliable |
| 50–79% | Partially Aligned — review missing skills |
| < 50% | Poorly Aligned — manual review required |

Formula: `correct_percentage = (same_skills / canonical_skills) × 100`
