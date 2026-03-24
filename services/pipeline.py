from __future__ import annotations

import asyncio

from models.schemas import CertificationReport, ExcelRow
from services.job_store import add_result, fail_job, increment_completed
from services.document_parser import fetch_url_content
from services.skill_comparator import compare_skills
from services.skill_extractor import extract_skills
from services.skill_normalizer import normalise_skills
from services.validation_reporter import generate_validation_report
from utils.logger import get_logger

logger = get_logger(__name__)

_SEMAPHORE = asyncio.Semaphore(3)


async def process_single_certification(row: ExcelRow) -> CertificationReport:
    """Run the full Steps 2–6 pipeline for a single ExcelRow.

    Steps 2a (PDF fetch + Azure DI) and 2b (cert page fetch) run concurrently.
    Agents 1 and 2 run via asyncio.to_thread so they don't block the event loop.
    If blob_skills_json is already present in the Excel row, Steps 3–4 are skipped.

    Args:
        row: A parsed Excel row with cert metadata and canonical skills.

    Returns:
        CertificationReport for this certification.
    """
    async with _SEMAPHORE:
        logger.info("Processing: %s", row.certificate_name)

        # Step 2 — Fetch both URLs concurrently with appropriate caps
        # cert page uses 4K cap (HTML landing page); exam guide uses 12K cap (PDF)
        from services.document_parser import fetch_cert_page_text, fetch_pdf_markdown
        cert_text, exam_text = await asyncio.gather(
            fetch_cert_page_text(row.certificate_url),   # cert PDF or landing page (4K cap)
            fetch_pdf_markdown(row.exam_resource_url),   # exam guide PDF (12K cap)
        )
        logger.info(
            "%s: cert_text=%d chars, exam_text=%d chars",
            row.certificate_name, len(cert_text), len(exam_text),
        )

        # Steps 3 & 4 — Extract then enrich skills (skipped if blob already in Excel)
        if row.blob_skills_json:
            blob_skills = row.blob_skills_json
            logger.info("%s: using pre-existing blob skills from Excel", row.certificate_name)
        else:
            # Step 3 — Agent 1: extract raw skill names from both texts
            raw_skill_names: list[str] = await asyncio.to_thread(
                extract_skills,
                row.certificate_name,
                exam_text,   # primary: exam guide content
                cert_text,   # supplementary: cert page / cert PDF
            )

            # Step 4 — Agent 2: enrich raw names into full Skill objects
            blob_skills = await asyncio.to_thread(
                normalise_skills,
                raw_skill_names,
                row.canonical_skills_json,
            )

        # Step 5 — Compare (pure Python, synchronous)
        comparison = compare_skills(
            certificate_name=row.certificate_name,
            canonical_skills=row.canonical_skills_json,
            blob_skills=blob_skills,
        )

        # Step 6 — Agent 3: generate validation report
        report = await asyncio.to_thread(generate_validation_report, comparison)

        logger.info(
            "Completed: %s — %.1f%% correct",
            row.certificate_name,
            report.validation_result.correct_percentage,
        )
        return report


async def _process_and_report(row: ExcelRow, job_id: str) -> None:
    """Process one certification and update the job store. Never raises."""
    try:
        report = await process_single_certification(row)
        add_result(job_id, report)
    except Exception as exc:
        logger.error("Pipeline failed for %s: %s", row.certificate_name, exc)
        increment_completed(job_id, failed=True)  # advance counter and record failure


async def run_pipeline_background(job_id: str, rows: list[ExcelRow]) -> None:
    """Background task: process all rows and stream results into the job store.

    Up to 3 certifications run concurrently (controlled by _SEMAPHORE in
    process_single_certification). Results appear in the job store as each
    certification finishes, enabling real-time progress polling from the frontend.

    Args:
        job_id: ID of the AnalyzeJob in the store.
        rows: All parsed Excel rows for this job.
    """
    try:
        tasks = [_process_and_report(row, job_id) for row in rows]
        await asyncio.gather(*tasks)
    except Exception as exc:
        logger.error("Job %s top-level error: %s", job_id, exc)
        fail_job(job_id, str(exc))


async def run_pipeline(rows: list[ExcelRow]) -> list[CertificationReport]:
    """Run the pipeline for all rows concurrently (up to 3 at a time via semaphore).

    Rows that raise unhandled exceptions are logged and excluded from the output
    so a single bad row never blocks the rest.

    Args:
        rows: All parsed Excel rows.

    Returns:
        List of CertificationReport objects (may be shorter than input if rows failed).
    """
    tasks = [process_single_certification(row) for row in rows]
    raw_results = await asyncio.gather(*tasks, return_exceptions=True)

    reports: list[CertificationReport] = []
    for row, result in zip(rows, raw_results):
        if isinstance(result, BaseException):
            logger.error("Pipeline failed for %s: %s", row.certificate_name, result)
        else:
            reports.append(result)

    return reports
