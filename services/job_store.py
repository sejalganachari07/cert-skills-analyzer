from __future__ import annotations

import uuid

from models.schemas import AnalyzeJob, CertificationReport, JobStatus
from utils.logger import get_logger

logger = get_logger(__name__)

_store: dict[str, AnalyzeJob] = {}
_MAX_JOBS = 200  # evict oldest when limit hit


def create_job(total: int) -> AnalyzeJob:
    """Create a new PROCESSING job and register it in the store."""
    if len(_store) >= _MAX_JOBS:
        oldest = next(iter(_store))
        del _store[oldest]
        logger.warning("Job store full — evicted oldest job %s", oldest)

    job = AnalyzeJob(
        job_id=str(uuid.uuid4()),
        status=JobStatus.PROCESSING,
        total=total,
        completed=0,
    )
    _store[job.job_id] = job
    return job


def get_job(job_id: str) -> AnalyzeJob | None:
    """Return the job or None if not found."""
    return _store.get(job_id)


def add_result(job_id: str, report: CertificationReport) -> None:
    """Append a completed report and advance the completed counter.

    Automatically marks the job COMPLETED when all rows are done.
    """
    job = _store.get(job_id)
    if not job:
        return
    job.results.append(report)
    job.completed += 1
    if job.completed >= job.total:
        job.status = JobStatus.COMPLETED
        logger.info("Job %s completed — %d/%d certifications", job_id, job.completed, job.total)


def increment_completed(job_id: str, failed: bool = False) -> None:
    """Increment completed count without adding a result (used for failed rows).

    Pass failed=True to also increment the failed counter so callers can
    distinguish partial success from full completion.
    """
    job = _store.get(job_id)
    if not job:
        return
    job.completed += 1
    if failed:
        job.failed += 1
    if job.completed >= job.total:
        job.status = JobStatus.COMPLETED


def fail_job(job_id: str, error: str) -> None:
    """Mark the job as FAILED with an error message."""
    job = _store.get(job_id)
    if job:
        job.status = JobStatus.FAILED
        job.error = error
        logger.error("Job %s failed: %s", job_id, error)
