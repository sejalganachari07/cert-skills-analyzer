from __future__ import annotations

import io
import json

from openpyxl import load_workbook

from models.schemas import ExcelRow, Skill
from utils.logger import get_logger

logger = get_logger(__name__)


def _normalise_header(header: object) -> str:
    return str(header).strip().lower().replace(" ", "_").replace("-", "_")


def _clean_string(value: object) -> str:
    """Strip whitespace and surrounding quotes from a cell string value."""
    s = str(value or "").strip()
    # remove surrounding single or double quotes that some exports add
    if len(s) >= 2 and s[0] in ('"', "'") and s[-1] == s[0]:
        s = s[1:-1].strip()
    return s


def _parse_url_from_json_array(value: object) -> str:
    """Unwrap a JSON array string like ["https://..."] and return the first URL.

    Falls back to treating the raw value as a plain URL string if it is not
    a JSON array (handles both column formats in the wild).
    """
    raw = _clean_string(value)
    if not raw:
        return ""
    if raw.startswith("["):
        try:
            urls = json.loads(raw)
            if isinstance(urls, list) and urls:
                return _clean_string(urls[0])
        except json.JSONDecodeError:
            pass
    # plain string fallback
    return raw


def _parse_skills_cell(value: object) -> list[Skill]:
    """Parse a spreadsheet cell containing a JSON array of skill objects.

    Tolerates extra fields (e.g. skill_id) that are not in all datasets.
    """
    if value is None:
        return []
    raw = str(value).strip()
    if not raw or raw in ("None", "nan"):
        return []
    try:
        data = json.loads(raw)
        if not isinstance(data, list):
            return []
        skills: list[Skill] = []
        for item in data:
            if isinstance(item, dict):
                try:
                    item.setdefault("source", "canonical")
                    skills.append(Skill(**item))
                except Exception as exc:
                    logger.warning("Skipping malformed skill object: %s — %s", item, exc)
        return skills
    except Exception as exc:
        logger.warning("Failed to parse skills JSON cell: %s", exc)
        return []


def parse_excel(file_bytes: bytes) -> list[ExcelRow]:
    """Parse .xlsx bytes and return a list of ExcelRow objects.

    Supports two column layouts:
    - Legacy:  certificate_url | exam_resource_url  | canonical_skills_json | blob_skills_json
    - Current: certificate_url | exam_resources_json | canonical_skills_json (no blob column)

    Rows with missing certificate_name or canonical_skills are skipped with a
    warning so the rest of the file still processes.

    Args:
        file_bytes: Raw bytes of the uploaded .xlsx file.

    Returns:
        List of ExcelRow objects, one per valid data row.
    """
    wb = load_workbook(filename=io.BytesIO(file_bytes), read_only=True, data_only=True)
    ws = wb.active
    if ws is None:
        logger.warning("Workbook has no active sheet")
        return []

    all_rows = list(ws.iter_rows(values_only=True))
    if not all_rows:
        return []

    headers = [_normalise_header(h) for h in all_rows[0]]
    result: list[ExcelRow] = []

    for row_idx, raw_row in enumerate(all_rows[1:], start=2):
        row: dict[str, object] = {
            headers[i]: raw_row[i]
            for i in range(min(len(headers), len(raw_row)))
        }

        try:
            cert_name = _clean_string(row.get("certificate_name") or "")
            if not cert_name:
                logger.warning("Row %d: missing certificate_name — skipping", row_idx)
                continue

            # certificate_url — plain string, clean only
            cert_url = _clean_string(row.get("certificate_url") or "")

            # exam URL — prefer exam_resources_json (JSON array), fall back to
            # exam_resource_url (plain string) for legacy files
            if "exam_resources_json" in row:
                exam_url = _parse_url_from_json_array(row.get("exam_resources_json"))
            else:
                exam_url = _parse_url_from_json_array(row.get("exam_resource_url") or "")

            canonical_skills = _parse_skills_cell(row.get("canonical_skills_json"))
            if not canonical_skills:
                logger.warning(
                    "Row %d (%s): canonical_skills_json is empty or missing — skipping row",
                    row_idx, cert_name,
                )
                continue

            blob_raw = _parse_skills_cell(row.get("blob_skills_json"))
            blob_skills = blob_raw if blob_raw else None

            result.append(
                ExcelRow(
                    certificate_name=cert_name,
                    certificate_url=cert_url,
                    exam_resource_url=exam_url,
                    canonical_skills_json=canonical_skills,
                    blob_skills_json=blob_skills,
                )
            )
        except Exception as exc:
            logger.warning("Row %d: failed to parse — skipping. Error: %s", row_idx, exc)

    logger.info("Parsed %d valid rows from Excel", len(result))
    return result
