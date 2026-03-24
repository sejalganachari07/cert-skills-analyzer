from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, File, HTTPException, UploadFile
from fastapi.responses import Response

from models.schemas import JobResponse, JobStatus
from services.excel_exporter import build_excel_report
from services.excel_parser import parse_excel
from services.job_store import create_job, get_job
from services.pipeline import run_pipeline_background
from utils.logger import get_logger

logger = get_logger(__name__)

router = APIRouter(prefix="/api/v1", tags=["pipeline"])


@router.post("/analyze", response_model=JobResponse)
async def analyze(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
) -> JobResponse:
    """Upload an .xlsx file to start an async analysis job.

    Returns immediately with a job_id. Poll GET /api/v1/jobs/{job_id}
    to track progress and retrieve results as they complete.
    """
    if not file.filename or not file.filename.endswith(".xlsx"):
        raise HTTPException(status_code=400, detail="File must be an .xlsx spreadsheet.")

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    try:
        rows = parse_excel(file_bytes)
    except Exception as exc:
        logger.error("Excel parsing failed: %s", exc)
        raise HTTPException(status_code=422, detail=f"Failed to parse Excel file: {exc}") from exc

    if not rows:
        raise HTTPException(status_code=422, detail="No valid certification rows found in the file.")

    job = create_job(len(rows))
    background_tasks.add_task(run_pipeline_background, job.job_id, rows)
    logger.info("Job %s started — %d certifications queued", job.job_id, len(rows))

    return JobResponse(
        job_id=job.job_id,
        status=job.status,
        total=job.total,
        completed=0,
        percent=0.0,
        results=[],
    )


@router.get("/jobs/{job_id}", response_model=JobResponse)
async def get_job_status(job_id: str) -> JobResponse:
    """Poll the status and partial results of a running or completed job."""
    job = get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")

    percent = round(job.completed / job.total * 100, 1) if job.total else 0.0

    return JobResponse(
        job_id=job.job_id,
        status=job.status,
        total=job.total,
        completed=job.completed,
        failed=job.failed,
        percent=percent,
        results=job.results,
        error=job.error,
    )


@router.get("/jobs/{job_id}/download", response_class=Response)
async def download_results(job_id: str) -> Response:
    """Download the completed job results as a formatted .xlsx report.

    Returns a three-sheet Excel file:
    - Summary: one row per certification with all metrics and AI analysis
    - Skill Details: full skill lists (canonical, blob, matched, missing, extra)
    - Canonical Skills: the ground-truth skill JSON from the uploaded Excel

    Only available once the job status is 'completed'.
    """
    job = get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    if job.status != JobStatus.COMPLETED:
        raise HTTPException(
            status_code=400,
            detail=f"Job is not completed yet (status: {job.status.value}). Wait until status is 'completed'.",
        )
    if not job.results:
        raise HTTPException(status_code=400, detail="Job completed but has no results to export.")

    xlsx_bytes = build_excel_report(job.results)

    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="cert-skills-report-{job_id[:8]}.xlsx"'},
    )
