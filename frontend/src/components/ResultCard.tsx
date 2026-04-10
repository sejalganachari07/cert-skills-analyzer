import { useState } from 'react'
import type { CertificationReport, SkillDetail } from '../api'

interface Props { report: CertificationReport }

// ── Tier badge ────────────────────────────────────────────────────────────────
function TierBadge({ pct }: { pct: number }) {
  if (pct >= 80) return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />Aligned
    </span>
  )
  if (pct >= 50) return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block" />Partial
    </span>
  )
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-600 border border-red-200">
      <span className="w-1.5 h-1.5 rounded-full bg-red-500 inline-block" />Poor
    </span>
  )
}

// ── Score ring ────────────────────────────────────────────────────────────────
function ScoreRing({ pct }: { pct: number }) {
  const r    = 20
  const circ = 2 * Math.PI * r
  const dash = (pct / 100) * circ
  const color = pct >= 80 ? '#10b981' : pct >= 50 ? '#f59e0b' : '#ef4444'
  return (
    <div className="relative w-14 h-14 shrink-0">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 48 48">
        <circle cx="24" cy="24" r={r} fill="none" stroke="#f1f5f9" strokeWidth="4" />
        <circle cx="24" cy="24" r={r} fill="none" stroke={color} strokeWidth="4"
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 0.6s ease' }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-gray-800">
        {pct.toFixed(0)}
      </span>
    </div>
  )
}

// ── Proficiency chip ──────────────────────────────────────────────────────────
function ProficiencyChip({ value }: { value: string }) {
  const map: Record<string, string> = {
    novice:           'bg-gray-100 text-gray-500',
    beginner:         'bg-gray-100 text-gray-500',
    fundamental:      'bg-gray-100 text-gray-500',
    basic_competency: 'bg-orange-50 text-orange-600',
    intermediate:     'bg-amber-50 text-amber-600',
    proficient:       'bg-orange-50 text-orange-700',
    advanced:         'bg-emerald-50 text-emerald-700',
    expert:           'bg-emerald-50 text-emerald-700',
  }
  const cls = map[value.toLowerCase()] ?? 'bg-gray-100 text-gray-500'
  return (
    <span className={`px-2 py-0.5 rounded-md text-xs font-medium whitespace-nowrap ${cls}`}>
      {value.replace(/_/g, ' ')}
    </span>
  )
}

// ── Truncated text cell ────────────────────────────────────────────────────────
function TruncatedCell({ text, maxLen = 70 }: { text: string; maxLen?: number }) {
  const [expanded, setExpanded] = useState(false)
  if (!text || text.trim() === '') return <span className="text-gray-300 italic text-xs">—</span>
  if (text.length <= maxLen) return <span className="text-gray-600 text-xs leading-relaxed">{text}</span>
  return (
    <span className="text-gray-600 text-xs leading-relaxed">
      {expanded ? text : text.slice(0, maxLen) + '…'}
      <button
        onClick={e => { e.stopPropagation(); setExpanded(!expanded) }}
        className="ml-1 text-orange-500 hover:text-orange-700 font-medium text-[10px] underline underline-offset-2"
      >
        {expanded ? 'less' : 'more'}
      </button>
    </span>
  )
}

// ── Skills table (no Level column) ───────────────────────────────────────────
function SkillsTable({ skills, emptyText }: { skills: SkillDetail[]; emptyText: string }) {
  const [showAll, setShowAll] = useState(false)
  const LIMIT   = 8
  const visible = showAll ? skills : skills.slice(0, LIMIT)

  if (skills.length === 0)
    return <p className="text-xs text-gray-400 italic py-2">{emptyText}</p>

  return (
    <div>
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-xs min-w-[720px]">
          <thead>
            <tr className="border-b border-gray-100">
              {[
                { h: 'Skill',       w: 'w-36'  },
                { h: 'Proficiency', w: 'w-28'  },
                { h: 'Score',       w: 'w-28'  },
                { h: 'Description', w: 'w-56'  },
                { h: 'Explanation', w: ''       },
              ].map(({ h, w }) => (
                <th key={h} className={`text-left text-gray-400 font-semibold pb-2 pr-4 uppercase tracking-wide text-[10px] ${w}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {visible.map((s, i) => (
              <tr key={i} className="group hover:bg-gray-50/60 transition-colors">
                <td className="py-2.5 pr-4 font-semibold text-gray-900 whitespace-nowrap text-xs">{s.skill_name}</td>
                <td className="py-2.5 pr-4"><ProficiencyChip value={s.proficiency} /></td>
                <td className="py-2.5 pr-4">
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          s.score >= 0.7 ? 'bg-emerald-500' : s.score >= 0.4 ? 'bg-amber-400' : 'bg-red-400'
                        }`}
                        style={{ width: `${Math.min(s.score * 100, 100)}%` }}
                      />
                    </div>
                    <span className="font-mono text-gray-500 text-[11px] tabular-nums">{s.score.toFixed(2)}</span>
                  </div>
                </td>
                <td className="py-2.5 pr-4 max-w-[224px]"><TruncatedCell text={s.description} /></td>
                <td className="py-2.5 pr-4"><TruncatedCell text={s.explanation} maxLen={90} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!showAll && skills.length > LIMIT && (
        <button onClick={() => setShowAll(true)}
          className="mt-3 text-xs font-medium text-orange-500 hover:text-orange-700 transition-colors flex items-center gap-1">
          Show all {skills.length} skills
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      )}
    </div>
  )
}

// ── Candidate profile graph view ──────────────────────────────────────────────
function SkillsGraph({ skills, certName }: { skills: SkillDetail[]; certName: string }) {
  if (skills.length === 0)
    return <p className="text-xs text-gray-400 italic py-2">No skills to display</p>

  // Group by domain (fall back to "General" if no domain)
  const groups: Record<string, SkillDetail[]> = {}
  for (const s of skills) {
    const key = s.domain?.trim() || 'General'
    ;(groups[key] ??= []).push(s)
  }
  const groupEntries = Object.entries(groups)

  const barColor = (score: number) =>
    score >= 0.7 ? '#10b981' : score >= 0.4 ? '#f59e0b' : '#ef4444'

  const bgColor = (score: number) =>
    score >= 0.7 ? 'bg-emerald-50 border-emerald-100' : score >= 0.4 ? 'bg-amber-50 border-amber-100' : 'bg-red-50 border-red-100'

  const labelColor = (score: number) =>
    score >= 0.7 ? 'text-emerald-700' : score >= 0.4 ? 'text-amber-700' : 'text-red-600'

  // Average score for the cert
  const avgScore = skills.reduce((a, s) => a + s.score, 0) / skills.length

  return (
    <div>
      {/* Profile header */}
      <div className="flex items-center justify-between mb-5 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-500 flex items-center justify-center shrink-0">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900">Candidate Skill Profile</p>
            <p className="text-xs text-gray-400">{certName} · {skills.length} skills</p>
          </div>
        </div>
        {/* Average score pill */}
        <div className="flex flex-col items-end gap-1">
          <span className="text-xs text-gray-400 font-medium">Avg. score</span>
          <div className="flex items-center gap-2">
            <div className="w-20 h-2 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${avgScore * 100}%`, backgroundColor: barColor(avgScore) }}
              />
            </div>
            <span className="font-bold text-sm tabular-nums" style={{ color: barColor(avgScore) }}>
              {(avgScore * 100).toFixed(0)}%
            </span>
          </div>
        </div>
      </div>

      {/* Score legend */}
      <div className="flex items-center gap-4 mb-5 flex-wrap">
        {[
          { label: 'Strong  ≥ 0.70', color: 'bg-emerald-500' },
          { label: 'Moderate  ≥ 0.40', color: 'bg-amber-400' },
          { label: 'Weak  < 0.40', color: 'bg-red-400' },
        ].map(({ label, color }) => (
          <span key={label} className="flex items-center gap-1.5 text-xs text-gray-500">
            <span className={`w-2.5 h-2.5 rounded-sm ${color}`} />
            {label}
          </span>
        ))}
      </div>

      {/* Skill bars grouped by domain */}
      <div className="space-y-5">
        {groupEntries.map(([domain, domainSkills]) => (
          <div key={domain}>
            {/* Domain header — only show if more than one group exists */}
            {groupEntries.length > 1 && (
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-2">
                <span className="w-3 h-px bg-gray-200 inline-block" />
                {domain}
                <span className="w-full h-px bg-gray-100 inline-block" />
              </p>
            )}
            <div className="space-y-2">
              {domainSkills.map((s, i) => {
                const pct = Math.min(Math.round(s.score * 100), 100)
                return (
                  <div key={i} className={`rounded-xl border px-4 py-3 ${bgColor(s.score)}`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-gray-800 truncate">{s.skill_name}</span>
                        <ProficiencyChip value={s.proficiency} />
                      </div>
                      <span
                        className={`text-xs font-bold tabular-nums shrink-0 ml-3 ${labelColor(s.score)}`}
                      >
                        {pct}%
                      </span>
                    </div>
                    {/* Bar */}
                    <div className="w-full h-2 bg-white/70 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-700 ease-out"
                        style={{ width: `${pct}%`, backgroundColor: barColor(s.score) }}
                      />
                    </div>
                    {/* Description line */}
                    {s.description && (
                      <p className="text-[11px] text-gray-500 mt-2 leading-relaxed line-clamp-2">{s.description}</p>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── View-toggle button group ───────────────────────────────────────────────────
type SkillView = 'table' | 'graph'

function ViewToggle({ view, onChange }: { view: SkillView; onChange: (v: SkillView) => void }) {
  return (
    <div className="flex items-center rounded-lg border border-gray-200 bg-gray-50 p-0.5 gap-0.5 shrink-0">
      {(['table', 'graph'] as SkillView[]).map(v => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
            view === v
              ? 'bg-white text-orange-600 shadow-sm border border-orange-100'
              : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          {v === 'table' ? (
            <>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M3 6h18M3 14h18M3 18h18" />
              </svg>
              Table
            </>
          ) : (
            <>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              Graph
            </>
          )}
        </button>
      ))}
    </div>
  )
}

// ── Skill pill ────────────────────────────────────────────────────────────────
function Tag({ name, variant }: { name: string; variant: 'green' | 'red' | 'yellow' | 'gray' }) {
  const cls = {
    green:  'bg-emerald-50 text-emerald-700 border-emerald-200',
    red:    'bg-red-50 text-red-600 border-red-200',
    yellow: 'bg-amber-50 text-amber-700 border-amber-200',
    gray:   'bg-gray-100 text-gray-500 border-gray-200',
  }[variant]
  return <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-medium border mr-1.5 mb-1.5 ${cls}`}>{name}</span>
}

function TagList({ skills, variant, emptyText }: { skills: string[]; variant: 'green' | 'red' | 'yellow' | 'gray'; emptyText: string }) {
  const [expanded, setExpanded] = useState(false)
  const LIMIT   = 10
  const visible = expanded ? skills : skills.slice(0, LIMIT)
  const hidden  = skills.length - LIMIT
  if (skills.length === 0) return <p className="text-xs text-gray-400 italic">{emptyText}</p>
  return (
    <div>
      {visible.map(s => <Tag key={s} name={s} variant={variant} />)}
      {!expanded && hidden > 0 && (
        <button onClick={() => setExpanded(true)}
          className="text-xs font-medium text-gray-400 hover:text-gray-600 transition-colors">
          +{hidden} more
        </button>
      )}
    </div>
  )
}

// ── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  return (
    <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 text-center">
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
      <p className="text-xs font-semibold text-gray-700 mt-0.5">{label}</p>
      <p className="text-xs text-gray-400">{sub}</p>
    </div>
  )
}

// ── Info row ──────────────────────────────────────────────────────────────────
function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="py-3 border-b border-gray-50 last:border-0 grid grid-cols-[140px_1fr] gap-3">
      <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide pt-0.5">{label}</span>
      <span className="text-sm text-gray-700 leading-relaxed">{value}</span>
    </div>
  )
}

// ── Section heading ────────────────────────────────────────────────────────────
function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-2">
      {children}
    </h3>
  )
}

// ── Gap Map ────────────────────────────────────────────────────────────────────
type DomainTree = Record<string, Record<string, string[]>> // domain → topic → skills[]

function buildTree(skills: string[], detailList: SkillDetail[]): DomainTree {
  const lookup = new Map<string, { domain: string; topic: string }>()
  for (const s of detailList) {
    lookup.set(s.skill_name.toLowerCase(), {
      domain: s.domain?.trim() || 'General',
      topic:  s.topic?.trim()  || 'Core',
    })
  }
  const tree: DomainTree = {}
  for (const skill of skills) {
    const info   = lookup.get(skill.toLowerCase()) ?? { domain: 'General', topic: 'Core' }
    const domain = info.domain
    const topic  = info.topic || 'Core'
    ;(tree[domain] ??= {})[topic] ??= []
    tree[domain][topic].push(skill)
  }
  return tree
}

function GapMap({ report }: { report: CertificationReport }) {
  const missingTree = buildTree(report.missing_skills, report.canonical_skills_detail)
  const extraTree   = buildTree(report.extra_skills,   report.blob_skills_detail)

  const hasGap = report.missing_skills.length > 0 || report.extra_skills.length > 0

  if (!hasGap)
    return (
      <div className="py-16 text-center">
        <div className="w-12 h-12 bg-emerald-50 border border-emerald-200 rounded-full flex items-center justify-center mx-auto mb-3">
          <svg className="w-5 h-5 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <p className="text-sm font-semibold text-gray-700">No skill gap detected</p>
        <p className="text-xs text-gray-400 mt-1">All canonical skills are covered by the AI extraction.</p>
      </div>
    )

  function DomainSection({ tree, variant }: { tree: DomainTree; variant: 'red' | 'amber' }) {
    const domains = Object.entries(tree)
    if (domains.length === 0) return <p className="text-xs text-gray-400 italic">None</p>

    const domainBorder = variant === 'red' ? 'border-red-200 bg-red-50/40' : 'border-amber-200 bg-amber-50/40'
    const domainLabel  = variant === 'red' ? 'text-red-700 bg-red-100'     : 'text-amber-700 bg-amber-100'
    const topicColor   = variant === 'red' ? 'text-red-500'                : 'text-amber-600'
    const skillCls     = variant === 'red'
      ? 'bg-white border border-red-200 text-red-700'
      : 'bg-white border border-amber-200 text-amber-700'

    return (
      <div className="space-y-3">
        {domains.map(([domain, topics]) => (
          <div key={domain} className={`rounded-xl border ${domainBorder} overflow-hidden`}>
            {/* Domain header */}
            <div className="flex items-center gap-2 px-4 py-2.5 border-b border-inherit">
              <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-md ${domainLabel}`}>
                {domain}
              </span>
              <span className="text-[10px] text-gray-400 font-medium">
                {Object.values(topics).flat().length} skill{Object.values(topics).flat().length !== 1 ? 's' : ''}
              </span>
            </div>
            {/* Topics (parents) → skills (children) */}
            <div className="px-4 py-3 space-y-3">
              {Object.entries(topics).map(([topic, skills]) => (
                <div key={topic}>
                  {Object.keys(topics).length > 1 && (
                    <p className={`text-[10px] font-semibold uppercase tracking-wide mb-1.5 flex items-center gap-1.5 ${topicColor}`}>
                      <svg className="w-2.5 h-2.5" fill="currentColor" viewBox="0 0 8 8">
                        <circle cx="4" cy="4" r="3" />
                      </svg>
                      {topic}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5 pl-4">
                    {skills.map(s => (
                      <span key={s} className={`inline-block px-2.5 py-1 rounded-lg text-xs font-medium ${skillCls}`}>
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Legend */}
      <div className="flex items-center gap-4 text-xs text-gray-500 flex-wrap">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-red-100 border border-red-200 inline-block" />
          Domain (high-level capability)
        </span>
        <span className="flex items-center gap-1.5">
          <svg className="w-2.5 h-2.5 text-gray-400" fill="currentColor" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3"/></svg>
          Topic (parent skill)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-14 h-4 rounded-lg border border-gray-200 bg-white" />
          Sub-skill
        </span>
      </div>

      {report.missing_skills.length > 0 && (
        <div>
          <SectionHeading>
            <span className="w-2 h-2 rounded-full bg-red-500 inline-block" />
            Missing skills — in canonical, not extracted ({report.missing_skills.length})
          </SectionHeading>
          <DomainSection tree={missingTree} variant="red" />
        </div>
      )}

      {report.extra_skills.length > 0 && (
        <div>
          <SectionHeading>
            <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
            Extra skills — extracted but not in canonical ({report.extra_skills.length})
          </SectionHeading>
          <DomainSection tree={extraTree} variant="amber" />
        </div>
      )}
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
type Tab = 'overview' | 'canonical' | 'blob' | 'analysis' | 'gap'

export default function ResultCard({ report }: Props) {
  const [open, setOpen]           = useState(false)
  const [tab, setTab]             = useState<Tab>('overview')
  const [canonicalView, setCanonicalView] = useState<SkillView>('table')
  const [blobView, setBlobView]   = useState<SkillView>('table')

  const pct          = report.validation_result.correct_percentage
  const incorrectPct = report.validation_result.incorrect_percentage
  const barColor     = pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-400' : 'bg-red-400'
  const scoreColor   = pct >= 80 ? 'text-emerald-600' : pct >= 50 ? 'text-amber-600' : 'text-red-500'

  const gapCount = report.missing_skills.length + report.extra_skills.length

  const TABS: { id: Tab; label: string; count?: number }[] = [
    { id: 'overview',  label: 'Overview' },
    { id: 'canonical', label: 'Canonical Skills', count: report.canonical_skills_detail.length },
    { id: 'blob',      label: 'AI Extracted',     count: report.blob_skills_detail.length },
    { id: 'gap',       label: 'Gap Map',           count: gapCount },
    { id: 'analysis',  label: 'Analysis' },
  ]

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden transition-shadow hover:shadow-md">

      {/* ── Collapsed header ── */}
      <button onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-6 py-4 hover:bg-gray-50/60 transition-colors text-left gap-4">

        <div className="flex items-center gap-4 min-w-0">
          <ScoreRing pct={pct} />
          <div className="min-w-0">
            <p className="font-semibold text-gray-900 truncate text-sm">{report.certification}</p>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <TierBadge pct={pct} />
              <span className="text-xs text-gray-400">
                {report.same_skills.length} matched · {report.missing_skills.length} missing · {report.extra_skills.length} extra
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden sm:flex flex-col items-end gap-1 w-28">
            <span className={`text-xs font-bold ${scoreColor}`}>{pct.toFixed(1)}%</span>
            <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full ${barColor} transition-all`} style={{ width: `${pct}%` }} />
            </div>
          </div>
          <svg className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>

      {/* ── Expanded body ── */}
      {open && (
        <div className="border-t border-gray-100">

          {/* Tab bar */}
          <div className="flex border-b border-gray-100 px-6 bg-gray-50/40 overflow-x-auto scrollbar-thin">
            {TABS.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 py-3 px-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap
                  ${tab === t.id
                    ? 'border-orange-500 text-orange-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}>
                {t.label}
                {t.count !== undefined && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    t.id === 'gap' && t.count > 0
                      ? tab === t.id ? 'bg-red-100 text-red-600' : 'bg-red-50 text-red-500'
                      : tab === t.id ? 'bg-orange-100 text-orange-600' : 'bg-gray-200 text-gray-500'
                  }`}>
                    {t.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="px-6 py-5">

            {/* ── Overview tab ── */}
            {tab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <StatCard label="Canonical" value={String(report.canonical_skills.length)} sub="ground truth skills" color="text-gray-800" />
                  <StatCard label="Extracted" value={String(report.blob_skills.length)}      sub="AI extracted"       color="text-gray-800" />
                  <StatCard label="Correct"   value={`${pct.toFixed(1)}%`}                   sub={`${report.same_skills.length} matched`}   color="text-emerald-600" />
                  <StatCard label="Gap"       value={`${incorrectPct.toFixed(1)}%`}           sub={`${report.missing_skills.length} missing`} color={incorrectPct > 0 ? 'text-red-500' : 'text-gray-400'} />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-medium mb-2">
                    <span className="text-gray-500">{report.same_skills.length} of {report.canonical_skills.length} canonical skills matched</span>
                    <span className={scoreColor}>{pct.toFixed(1)}%</span>
                  </div>
                  <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${barColor} transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex justify-between text-[11px] text-gray-400 mt-1">
                    <span>0%</span><span>50%</span><span>100%</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">Matched</p>
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">{report.same_skills.length}</span>
                    </div>
                    <TagList skills={report.same_skills} variant="green" emptyText="None matched" />
                  </div>
                  <div className="rounded-xl border border-red-100 bg-red-50/50 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs font-semibold text-red-600 uppercase tracking-wide">Missing</p>
                      <span className="text-xs font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded-full">{report.missing_skills.length}</span>
                    </div>
                    <TagList skills={report.missing_skills} variant="red" emptyText="None missing" />
                  </div>
                  <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide">Extra</p>
                      <span className="text-xs font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">{report.extra_skills.length}</span>
                    </div>
                    <TagList skills={report.extra_skills} variant="yellow" emptyText="None extra" />
                  </div>
                </div>

                {gapCount > 0 && (
                  <button
                    onClick={() => setTab('gap')}
                    className="w-full flex items-center justify-between px-5 py-3.5 rounded-xl bg-red-500 hover:bg-red-600 text-white transition-colors shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                        <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                        </svg>
                      </div>
                      <div className="text-left">
                        <p className="text-sm font-semibold leading-tight">View Skill Gap Map</p>
                        <p className="text-xs text-white/70 leading-tight">{report.missing_skills.length} missing · {report.extra_skills.length} extra — grouped by domain</p>
                      </div>
                    </div>
                    <svg className="w-4 h-4 text-white/80 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                )}
              </div>
            )}

            {/* ── Canonical tab ── */}
            {tab === 'canonical' && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <SectionHeading>Ground-truth skills from Excel input</SectionHeading>
                  <ViewToggle view={canonicalView} onChange={setCanonicalView} />
                </div>
                {canonicalView === 'table'
                  ? <SkillsTable skills={report.canonical_skills_detail} emptyText="No canonical skills found" />
                  : <SkillsGraph skills={report.canonical_skills_detail} certName={report.certification} />
                }
              </div>
            )}

            {/* ── Blob tab ── */}
            {tab === 'blob' && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <SectionHeading>Skills extracted by the AI pipeline</SectionHeading>
                  <ViewToggle view={blobView} onChange={setBlobView} />
                </div>
                {blobView === 'table'
                  ? <SkillsTable skills={report.blob_skills_detail} emptyText="No blob skills extracted" />
                  : <SkillsGraph skills={report.blob_skills_detail} certName={report.certification} />
                }
              </div>
            )}

            {/* ── Gap Map tab ── */}
            {tab === 'gap' && (
              <GapMap report={report} />
            )}

            {/* ── Analysis tab ── */}
            {tab === 'analysis' && (
              <div className="space-y-5">
                <div>
                  <SectionHeading>Root cause analysis</SectionHeading>
                  <div className="rounded-xl border border-gray-100 bg-gray-50/60 divide-y divide-gray-100">
                    <InfoRow label="Summary"     value={report.incorrect_data_reason.summary} />
                    <InfoRow label="What's Wrong" value={report.incorrect_data_reason.what_is_wrong} />
                    <InfoRow label="Root Cause"  value={report.incorrect_data_reason.root_cause} />
                  </div>
                </div>

                {(report.incorrect_data_reason.what_needs_to_be_corrected.missing_skills_to_add.length > 0 ||
                  report.incorrect_data_reason.what_needs_to_be_corrected.skills_to_reconsider_or_remove.length > 0) && (
                  <div>
                    <SectionHeading>Recommended corrections</SectionHeading>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {report.incorrect_data_reason.what_needs_to_be_corrected.missing_skills_to_add.length > 0 && (
                        <div className="rounded-xl border border-red-100 bg-red-50/50 p-4">
                          <p className="text-xs font-semibold text-red-600 uppercase tracking-wide mb-3">
                            Add to blob ({report.incorrect_data_reason.what_needs_to_be_corrected.missing_skills_to_add.length})
                          </p>
                          <TagList skills={report.incorrect_data_reason.what_needs_to_be_corrected.missing_skills_to_add} variant="red" emptyText="None" />
                        </div>
                      )}
                      {report.incorrect_data_reason.what_needs_to_be_corrected.skills_to_reconsider_or_remove.length > 0 && (
                        <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-4">
                          <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide mb-3">
                            Reconsider / Remove ({report.incorrect_data_reason.what_needs_to_be_corrected.skills_to_reconsider_or_remove.length})
                          </p>
                          <TagList skills={report.incorrect_data_reason.what_needs_to_be_corrected.skills_to_reconsider_or_remove} variant="yellow" emptyText="None" />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {report.human_validation_note && (
                  <div className="rounded-xl border border-orange-200 bg-orange-50 p-4 flex gap-3">
                    <div className="w-8 h-8 rounded-lg bg-orange-100 flex items-center justify-center shrink-0 mt-0.5">
                      <svg className="w-4 h-4 text-orange-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-orange-700 uppercase tracking-wide mb-1">Human Validation Note</p>
                      <p className="text-sm text-gray-700 leading-relaxed">{report.human_validation_note}</p>
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>
        </div>
      )}
    </div>
  )
}
