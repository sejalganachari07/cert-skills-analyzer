export interface ValidationResult {
  correct_percentage: number
  incorrect_percentage: number
}

export interface WhatNeedsToBeCorreected {
  missing_skills_to_add: string[]
  skills_to_reconsider_or_remove: string[]
}

export interface IncorrectDataReason {
  summary: string
  what_is_wrong: string
  root_cause: string
  what_needs_to_be_corrected: WhatNeedsToBeCorreected
}

export interface SkillDetail {
  skill_name: string
  proficiency: string
  score: number
  level: number
  explanation: string
  description: string
  domain?: string
  topic?: string
}

export interface CertificationReport {
  certification: string
  canonical_skills: string[]
  canonical_skills_detail: SkillDetail[]
  blob_skills: string[]
  blob_skills_detail: SkillDetail[]
  same_skills: string[]
  missing_skills: string[]
  extra_skills: string[]
  validation_result: ValidationResult
  incorrect_data_reason: IncorrectDataReason
  human_validation_note: string
}

export interface JobResponse {
  job_id: string
  status: 'processing' | 'completed' | 'failed'
  total: number
  completed: number
  percent: number
  results: CertificationReport[]
  error?: string
}

export async function uploadExcel(file: File): Promise<JobResponse> {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch('/api/v1/analyze', { method: 'POST', body: form })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Upload failed (${res.status})`)
  }
  return res.json()
}

export async function pollJob(jobId: string): Promise<JobResponse> {
  const res = await fetch(`/api/v1/jobs/${jobId}`)
  if (!res.ok) throw new Error('Failed to fetch job status')
  return res.json()
}
