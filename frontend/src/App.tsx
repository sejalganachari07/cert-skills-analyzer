import { useState, useEffect, useCallback, useRef } from 'react'
import { uploadExcel, pollJob } from './api'
import type { JobResponse } from './api'
import UploadZone from './components/UploadZone'
import ProgressBar from './components/ProgressBar'
import ResultCard from './components/ResultCard'

type AppState = 'idle' | 'uploading' | 'processing' | 'done' | 'error'

const STEPS = [
  { n: '01', label: 'Parse Excel',       sub: 'Read cert rows'         },
  { n: '02', label: 'Fetch Documents',   sub: 'PDF + exam guide'       },
  { n: '03', label: 'Extract Skills',    sub: 'Agent 1 — GPT-4o'       },
  { n: '04', label: 'Normalise Skills',  sub: 'Agent 2 — GPT-4o'       },
  { n: '05', label: 'Compare',           sub: 'Exact + fuzzy match'    },
  { n: '06', label: 'Validate & Report', sub: 'Agent 3 — analysis'     },
]

export default function App() {
  const [appState, setAppState] = useState<AppState>('idle')
  const [jobId, setJobId]       = useState<string | null>(null)
  const [job, setJob]           = useState<JobResponse | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPolling = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
  }

  useEffect(() => {
    if (!jobId || appState !== 'processing') return
    pollRef.current = setInterval(async () => {
      try {
        const data = await pollJob(jobId)
        setJob(data)
        if (data.status === 'completed' || data.status === 'failed') {
          stopPolling()
          setAppState(data.status === 'completed' ? 'done' : 'error')
          if (data.error) setErrorMsg(data.error)
        }
      } catch { /* keep polling */ }
    }, 1500)
    return stopPolling
  }, [jobId, appState])

  const handleUpload = useCallback(async (file: File) => {
    setAppState('uploading')
    setErrorMsg('')
    try {
      const data = await uploadExcel(file)
      setJob(data)
      setJobId(data.job_id)
      setAppState('processing')
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Upload failed')
      setAppState('error')
    }
  }, [])

  const handleReset = () => {
    stopPolling(); setAppState('idle'); setJob(null); setJobId(null); setErrorMsg('')
  }

  const downloadJson = () => {
    if (!job) return
    const blob = new Blob([JSON.stringify(job.results, null, 2)], { type: 'application/json' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href = url; a.download = 'cert-skills-analysis.json'; a.click()
    URL.revokeObjectURL(url)
  }

  const aligned  = job?.results.filter(r => r.validation_result.correct_percentage >= 80).length  ?? 0
  const partial  = job?.results.filter(r => { const p = r.validation_result.correct_percentage; return p >= 50 && p < 80 }).length ?? 0
  const poor     = job?.results.filter(r => r.validation_result.correct_percentage < 50).length   ?? 0

  return (
    <div className="min-h-screen bg-gray-50">

      {/* ── Top nav ── */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-orange-500 flex items-center justify-center shrink-0">
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
              </svg>
            </div>
            <div>
              <span className="font-semibold text-gray-900 text-sm">Cert Skills Analyzer</span>
              <span className="hidden sm:inline text-xs text-gray-400 ml-2">AI-powered gap analysis</span>
            </div>
          </div>
          {appState !== 'idle' && (
            <button onClick={handleReset}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-900 border border-gray-200 hover:border-gray-300 rounded-lg px-3 py-1.5 transition-all">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m-8-8h16" transform="rotate(45 12 12)" />
              </svg>
              New Analysis
            </button>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10">

        {/* ── IDLE: hero + upload ── */}
        {appState === 'idle' && (
          <div className="max-w-2xl mx-auto">
            <div className="text-center mb-10">
              <span className="inline-block text-xs font-semibold text-orange-600 bg-orange-50 border border-orange-200 rounded-full px-3 py-1 mb-4 tracking-wide uppercase">
                6-Step AI Pipeline
              </span>
              <h1 className="text-4xl font-bold text-gray-900 mb-3 leading-tight">
                Certification Skill<br />Gap Analysis
              </h1>
              <p className="text-gray-500 text-sm leading-relaxed max-w-md mx-auto">
                Upload an Excel file with certification rows. The pipeline extracts, enriches, and
                validates skills against your canonical ground truth — automatically.
              </p>
            </div>

            {/* Pipeline steps */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-8">
              {STEPS.map((s) => (
                <div key={s.n} className="flex flex-col items-center text-center p-2">
                  <div className="w-8 h-8 rounded-full bg-orange-50 border border-orange-200 text-orange-600 text-xs font-bold flex items-center justify-center mb-1.5">
                    {s.n}
                  </div>
                  <p className="text-xs font-medium text-gray-700 leading-tight">{s.label}</p>
                  <p className="text-xs text-gray-400 leading-tight">{s.sub}</p>
                </div>
              ))}
            </div>

            {/* Upload card */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
              <UploadZone onUpload={handleUpload} />
            </div>
          </div>
        )}

        {/* ── UPLOADING ── */}
        {appState === 'uploading' && (
          <div className="flex flex-col items-center justify-center py-40 gap-4">
            <div className="w-10 h-10 border-[3px] border-orange-200 border-t-orange-500 rounded-full animate-spin" />
            <p className="text-sm font-medium text-gray-600">Uploading and parsing Excel file…</p>
          </div>
        )}

        {/* ── PROCESSING / DONE ── */}
        {(appState === 'processing' || appState === 'done') && job && (
          <div className="space-y-6">

            {/* Job summary card */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
                <div>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1">
                    {appState === 'processing' ? 'Pipeline running…' : 'Analysis complete'}
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-bold text-gray-900">{job.completed}</span>
                    <span className="text-lg text-gray-400">/ {job.total}</span>
                    <span className="text-sm text-gray-500">certifications processed</span>
                    {appState === 'processing' && (
                      <div className="w-4 h-4 border-2 border-orange-300 border-t-orange-500 rounded-full animate-spin ml-1" />
                    )}
                  </div>
                </div>
                {appState === 'done' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <a href={`/api/v1/jobs/${jobId}/download`} download
                      className="inline-flex items-center gap-2 bg-white border border-gray-200 hover:border-gray-300 text-gray-700 hover:text-gray-900 px-4 py-2 rounded-xl text-sm font-medium transition-all shadow-sm">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                      Excel Report
                    </a>
                    <button onClick={downloadJson}
                      className="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-medium transition-all shadow-sm">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                      JSON Report
                    </button>
                  </div>
                )}
              </div>

              <ProgressBar percent={job.percent} total={job.total} completed={job.completed} />

              {job.results.length > 0 && (
                <div className="grid grid-cols-3 gap-4 mt-5 pt-5 border-t border-gray-100">
                  {[
                    { label: 'Fully Aligned', sub: '≥ 80% correct',  count: aligned, color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200' },
                    { label: 'Partially Aligned', sub: '50 – 79%',   count: partial, color: 'text-amber-600',   bg: 'bg-amber-50',   border: 'border-amber-200'   },
                    { label: 'Poorly Aligned',    sub: '< 50%',      count: poor,    color: 'text-red-500',    bg: 'bg-red-50',     border: 'border-red-200'     },
                  ].map(({ label, sub, count, color, bg, border }) => (
                    <div key={label} className={`${bg} border ${border} rounded-xl p-4 text-center`}>
                      <p className={`text-3xl font-bold ${color}`}>{count}</p>
                      <p className="text-xs font-semibold text-gray-700 mt-1">{label}</p>
                      <p className="text-xs text-gray-400">{sub}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Results */}
            {job.results.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-widest">
                    Results — {job.results.length} certification{job.results.length !== 1 ? 's' : ''}
                  </h2>
                  {appState === 'processing' && (
                    <span className="text-xs text-orange-500 font-medium animate-pulse">Live updating…</span>
                  )}
                </div>
                <div className="space-y-3">
                  {job.results.map((report, i) => <ResultCard key={i} report={report} />)}
                </div>
              </div>
            )}

            {appState === 'processing' && job.results.length === 0 && (
              <div className="bg-white rounded-2xl border border-gray-200 py-20 text-center">
                <div className="w-8 h-8 border-2 border-orange-200 border-t-orange-500 rounded-full animate-spin mx-auto mb-4" />
                <p className="text-sm font-medium text-gray-500">Running AI pipeline…</p>
                <p className="text-xs text-gray-400 mt-1">First result will appear shortly</p>
              </div>
            )}
          </div>
        )}

        {/* ── ERROR ── */}
        {appState === 'error' && (
          <div className="max-w-sm mx-auto text-center py-32">
            <div className="w-14 h-14 bg-red-50 border border-red-200 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Something went wrong</h2>
            <p className="text-sm text-gray-500 mb-6">{errorMsg || 'An unexpected error occurred.'}</p>
            <button onClick={handleReset}
              className="bg-orange-500 hover:bg-orange-600 text-white px-6 py-2.5 rounded-xl text-sm font-medium transition-all">
              Try again
            </button>
          </div>
        )}
      </main>
    </div>
  )
}
