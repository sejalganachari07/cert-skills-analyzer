from __future__ import annotations

from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


class Skill(BaseModel):
    skill_name: str
    proficiency: str = "intermediate"   # accept any value from the Excel
    score: float = Field(default=0.5, ge=0.0, le=1.0)
    level: int = Field(default=5, ge=1, le=10)
    explanation: str = ""
    description: str = ""
    domain: Optional[str] = None
    topic: Optional[str] = None
    source: Optional[str] = None  # "canonical" or "blob"
    skill_id: Optional[int] = None


class ExcelRow(BaseModel):
    certificate_name: str
    certificate_url: str
    exam_resource_url: str
    canonical_skills_json: list[Skill]
    blob_skills_json: Optional[list[Skill]] = None


class ComparisonResult(BaseModel):
    certificate_name: str
    canonical_skills: list[Skill]
    blob_skills: list[Skill]
    same_skills: list[str]
    missing_skills: list[str]
    extra_skills: list[str]


class ValidationResult(BaseModel):
    correct_percentage: float
    incorrect_percentage: float


class WhatNeedsToBeCorreected(BaseModel):  # typo preserved — matches spec
    missing_skills_to_add: list[str]
    skills_to_reconsider_or_remove: list[str]


class IncorrectDataReason(BaseModel):
    summary: str
    what_is_wrong: str
    root_cause: str
    what_needs_to_be_corrected: WhatNeedsToBeCorreected


class CertificationReport(BaseModel):
    certification: str
    canonical_skills: list[str]
    canonical_skills_detail: list[Skill] = Field(default_factory=list)
    blob_skills: list[str]
    blob_skills_detail: list[Skill] = Field(default_factory=list)
    same_skills: list[str]
    missing_skills: list[str]
    extra_skills: list[str]
    validation_result: ValidationResult
    incorrect_data_reason: IncorrectDataReason
    human_validation_note: str


class PipelineResponse(BaseModel):
    status: str
    total_certifications: int
    results: list[CertificationReport]


# ── Job / async processing models ─────────────────────────────────────────────

class JobStatus(str, Enum):
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class AnalyzeJob(BaseModel):
    job_id: str
    status: JobStatus
    total: int
    completed: int
    failed: int = 0
    results: list[CertificationReport] = Field(default_factory=list)
    error: Optional[str] = None


class JobResponse(BaseModel):
    job_id: str
    status: JobStatus
    total: int
    completed: int
    failed: int = 0
    percent: float
    results: list[CertificationReport]
    error: Optional[str] = None
