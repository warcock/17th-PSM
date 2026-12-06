import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDatabase } from '../lib/store'
import { useAuth } from '../contexts/AuthContext'
import { PageHeader, StatusChip, SectionLabel, EmptyState } from '../components/ui'
import { formatDate, personById } from '../lib/seed'
import { parCounts } from '../lib/actions'
import { PAR_TYPE_LABELS, can } from '../types'
import { ArrowUpRight, ArrowRight } from 'lucide-react'

// ─── Manual weekly hours — stored locally, resets each Monday ────────────────

const HOURS_KEY = 'sasp-weekly-hours'

function currentWeekKey() {
  const d = new Date()
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)) // Monday of this week
  return d.toISOString().slice(0, 10)
}

function WeeklyHours({ activeCount }: { activeCount: number }) {
  const [hours, setHours] = useState(() => {
    try {
      const raw = localStorage.getItem(HOURS_KEY)
      if (!raw) return 0
      const parsed = JSON.parse(raw)
      return parsed.week === currentWeekKey() ? Number(parsed.hours) || 0 : 0
    } catch {
      return 0
    }
  })

  const update = (v: number) => {
    const n = Math.max(0, v)
    setHours(n)
    try { localStorage.setItem(HOURS_KEY, JSON.stringify({ week: currentWeekKey(), hours: n })) } catch { /* ignore */ }
  }

  return (
    <section className="card p-5">
      <SectionLabel>Weekly hours</SectionLabel>
      <div className="flex items-end gap-3 mt-1">
        <input
          type="number"
          min={0}
          step="0.5"
          value={hours || ''}
          onChange={(e) => update(parseFloat(e.target.value) || 0)}
          placeholder="0"
          className="w-36 bg-transparent border-b border-lineSoft focus:border-accent focus:outline-none font-serif text-[36px] font-semibold tabular-nums leading-none pb-1 text-ink"
        />
        <div className="pb-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-micro text-muted">hours logged</div>
          {hours > 0 && (
            <div className="text-[11px] text-muted/80 mt-0.5">≈ {(hours / Math.max(activeCount, 1)).toFixed(1)} hrs / active officer</div>
          )}
        </div>
      </div>
      <p className="text-[11px] text-muted/80 mt-3">Entered manually — resets each Monday.</p>
    </section>
  )
}

// ─── Trooper weekly activity — logged by supervisors+, resets each Monday ────

const ACT_KEY = 'sasp-trooper-activity'
const TROOPER_RANKS = ['Senior Trooper', 'Trooper II', 'Trooper', 'Officer']

interface ActivityEntry {
  id: string
  personnelId: string
  points: number
  note: string
  by: string
  at: string
}

function loadActivity(): { week: string; entries: ActivityEntry[] } {
  try {
    const raw = localStorage.getItem(ACT_KEY)
    if (!raw) return { week: currentWeekKey(), entries: [] }
    const parsed = JSON.parse(raw)
    return { week: parsed.week || currentWeekKey(), entries: Array.isArray(parsed.entries) ? parsed.entries : [] }
  } catch {
    return { week: currentWeekKey(), entries: [] }
  }
}

export default function Dashboard() {
  const { db } = useDatabase()
  const { userProfile, role } = useAuth()
  const canLog = can(role, 'personnel.edit') // supervisors and above
  const [activity, setActivity] = useState(loadActivity)
  const [actForm, setActForm] = useState({ personnelId: '', points: '', note: '' })

  const stats = useMemo(() => {
    if (!db) return null
    const officers = db.personnel.filter((p) => p.kind === 'officer')
    const cadets = db.personnel.filter((p) => p.kind === 'cadet' && !db.cadetRecords.find((c) => c.personnelId === p.id)?.graduated)
    const active = officers.filter((p) => p.status === 'Active')
    const loa = officers.filter((p) => p.status === 'LOA')
    const suspended = officers.filter((p) => p.status === 'Suspended')
    const pars = parCounts(db)
    const vacant = db.vacantPositions.filter((v) => /vacant/i.test(v.status))
    return { officers, cadets, active, loa, suspended, pars, vacant, total: db.personnel.length }
  }, [db])

  // officers on LOA with their expected return date from the completed LOA PAR
  const leaveData = useMemo(() => {
    if (!db) return []
    return db.personnel
      .filter((p) => p.kind === 'officer' && p.status === 'LOA')
      .map((p) => {
        const par = db.pars
          .filter((x) => x.type === 'loa' && x.subjectId === p.id && (x.status === 'completed' || x.status === 'approved'))
          .sort((a, b) => (b.completedAt || b.decidedAt || '').localeCompare(a.completedAt || a.decidedAt || ''))[0]
        return { p, since: par?.fields.startDate || '', until: par?.fields.returnDate || '' }
      })
      .sort((a, b) => a.p.fullName.localeCompare(b.p.fullName))
  }, [db])

  const recentEvents = useMemo(() => {
    if (!db) return []
    return [...db.careerEvents]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 9)
  }, [db])

  const pendingPars = useMemo(() => {
    if (!db) return []
    return db.pars
      .filter((p) => ['submitted', 'under_review', 'info_requested'].includes(p.status))
      .sort((a, b) => (a.submittedAt || '').localeCompare(b.submittedAt || ''))
      .slice(0, 6)
  }, [db])

  // weekly trooper activity (resets with the ISO week)
  const weekEntries = activity.week === currentWeekKey() ? activity.entries : []

  const eligibleTroopers = useMemo(() => {
    if (!db) return []
    return db.personnel.filter((p) => p.kind === 'officer' && TROOPER_RANKS.includes(p.rank))
  }, [db])

  const topTroopers = useMemo(() => {
    const totals = new Map<string, number>()
    for (const e of weekEntries) totals.set(e.personnelId, (totals.get(e.personnelId) || 0) + e.points)
    return eligibleTroopers
      .map((p) => ({ p, points: totals.get(p.id) || 0 }))
      .sort((a, b) => b.points - a.points || a.p.fullName.localeCompare(b.p.fullName))
      .slice(0, 5)
  }, [eligibleTroopers, weekEntries])

  const logActivity = () => {
    const points = parseFloat(actForm.points)
    if (!actForm.personnelId || !(points > 0)) return
    const entry: ActivityEntry = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      personnelId: actForm.personnelId,
      points,
      note: actForm.note.trim(),
      by: userProfile?.display_name || 'Supervisor',
      at: new Date().toISOString(),
    }
    const next = { week: currentWeekKey(), entries: [...weekEntries, entry] }
    setActivity(next)
    try { localStorage.setItem(ACT_KEY, JSON.stringify(next)) } catch { /* ignore */ }
    setActForm({ personnelId: '', points: '', note: '' })
  }

  const recentDiscipline = useMemo(() => {
    if (!db) return []
    return [...db.disciplinaryRecords]
      .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn))
      .slice(0, 5)
  }, [db])

  if (!db || !stats) return null

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

  const headline: Array<{ label: string; value: number | string; sub?: string; tone?: string; to?: string }> = [
    { label: 'Sworn personnel', value: stats.active.length, sub: `of ${stats.officers.length} commissioned`, to: '/personnel' },
    { label: 'In training', value: stats.cadets.length, sub: 'active cadets', to: '/cadets' },
    { label: 'On leave', value: stats.loa.length, sub: 'LOA — absent', to: '/personnel' },
    { label: 'Suspended', value: stats.suspended.length, sub: 'awaiting review', to: '/discipline' },
    { label: 'Open requests', value: stats.pars.pending, sub: `${stats.pars.awaitingApproval} awaiting completion`, to: '/pars' },
    { label: 'Vacant billets', value: stats.vacant.length, sub: 'unfilled roster slots', to: '/personnel' },
  ]

  return (
    <div>
      <PageHeader
        eyebrow={today}
        title={`Welcome back, ${userProfile?.display_name?.split(' ')[0] || 'Commander'}.`}
        titleClassName="font-sans"
        sub="Command overview of SASP personnel administration — records, requests, and organizational readiness."
        actions={
          <Link to="/pars/new" className="btn-primary">
            New action request <ArrowUpRight size={15} />
          </Link>
        }
      />

      {/* ── Ledger strip — editorial stats, not cards ── */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 border-y border-lineSoft divide-x divide-lineSoft/70">
        {headline.map((h) => (
          <Link
            key={h.label}
            to={h.to || '/'}
            className="group px-5 py-5 first:pl-0 hover:bg-surface/70 transition-colors"
          >
            <div className="font-serif text-[34px] font-semibold leading-none text-ink tabular-nums group-hover:text-accent transition-colors">
              {h.value}
            </div>
            <div className="text-[11px] font-semibold uppercase tracking-micro text-muted mt-2">{h.label}</div>
            {h.sub && <div className="text-[11px] text-muted/80 mt-0.5">{h.sub}</div>}
          </Link>
        ))}
      </div>

      {/* ── Main grid ── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 mt-8">
        {/* Left — activity + requests */}
        <div className="xl:col-span-7 space-y-8">
          {/* Recent personnel activity */}
          <section>
            <SectionLabel right={<Link to="/career" className="link text-[12px] inline-flex items-center gap-1">Full register <ArrowRight size={13} /></Link>}>
              Recent personnel activity
            </SectionLabel>
            <div className="card divide-y divide-lineSoft/70">
              {recentEvents.length === 0 && <EmptyState title="No recorded activity" sub="Personnel actions will appear here as they are recorded." />}
              {recentEvents.map((e) => {
                const p = personById(db, e.personnelId)
                return (
                  <Link
                    key={e.id}
                    to={p ? `/personnel/${p.id}` : '#'}
                    className="flex items-start gap-4 px-5 py-3.5 hover:bg-ivory/40 transition-colors"
                  >
                    <div className="w-14 shrink-0 pt-0.5">
                      <div className="text-[11px] font-semibold text-muted tabular-nums">{formatDate(e.date)}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-medium text-ink truncate">{e.title}</div>
                      <div className="text-[12px] text-muted truncate">
                        {p ? `${p.fullName} · #${p.callsign}` : 'Unknown personnel'}
                        {e.description ? ` — ${e.description}` : ''}
                      </div>
                    </div>
                    <StatusChip status={e.type.replace(/_/g, ' ')} />
                  </Link>
                )
              })}
            </div>
          </section>

          {/* Pending PARs */}
          <section>
            <SectionLabel right={<Link to="/pars" className="link text-[12px] inline-flex items-center gap-1">PAR register <ArrowRight size={13} /></Link>}>
              Action requests awaiting review
            </SectionLabel>
            <div className="card divide-y divide-lineSoft/70">
              {pendingPars.length === 0 && (
                <EmptyState title="No requests awaiting review" sub="New PARs will appear here for command review." />
              )}
              {pendingPars.map((par) => {
                const subject = personById(db, par.subjectId)
                return (
                  <Link key={par.id} to={`/pars/${par.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-ivory/40 transition-colors">
                    <span className="font-mono text-[11.5px] text-muted w-28 shrink-0">{par.ref}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-medium text-ink">{PAR_TYPE_LABELS[par.type]}</div>
                      <div className="text-[12px] text-muted truncate">
                        {subject ? `${subject.fullName} · #${subject.callsign}` : 'Unknown'} · by {par.requesterName}
                      </div>
                    </div>
                    <StatusChip status={par.status} />
                  </Link>
                )
              })}
            </div>
          </section>
        </div>

        {/* Right — leave, hours, discipline */}
        <div className="xl:col-span-5 space-y-8">
          {/* Officers on leave */}
          <section>
            <SectionLabel right={<Link to="/personnel" className="link text-[12px] inline-flex items-center gap-1">Files <ArrowRight size={13} /></Link>}>
              Officers on leave
            </SectionLabel>
            <div className="card divide-y divide-lineSoft/70">
              {leaveData.length === 0 && (
                <EmptyState title="Everyone is on duty" sub="No personnel currently on leave of absence." />
              )}
              {leaveData.map(({ p, since, until }) => (
                <Link key={p.id} to={`/personnel/${p.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-ivory/40 transition-colors">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-medium text-ink truncate">{p.fullName}</div>
                    <div className="text-[11.5px] text-muted truncate">
                      {p.rank || '—'}{p.callsign ? ` · #${p.callsign}` : ''} · since {since ? formatDate(since) : '—'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[9.5px] font-semibold uppercase tracking-micro text-muted">until</div>
                    <div className="text-[12.5px] font-semibold text-ink tabular-nums">{until ? formatDate(until) : 'Indefinite'}</div>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* Manual weekly hours */}
          <WeeklyHours activeCount={stats.active.length} />

          {/* Top troopers this week */}
          <section className="card p-5">
            <SectionLabel right={
              <span className="text-[10px] font-mono uppercase tracking-micro text-muted">
                Week of {formatDate(currentWeekKey())}
              </span>
            }>
              Top troopers
            </SectionLabel>
            <ol className="divide-y divide-lineSoft/60">
              {topTroopers.map(({ p, points }, i) => (
                <li key={p.id}>
                  <Link to={`/personnel/${p.id}`} className="flex items-center gap-3 py-2.5 hover:bg-ivory/40 -mx-2 px-2 rounded-md transition-colors">
                    <span className={`font-serif text-[20px] font-semibold w-7 text-center tabular-nums ${i === 0 ? 'text-amber' : i < 3 ? 'text-ink' : 'text-muted'}`}>
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-medium text-ink truncate">{p.fullName}</div>
                      <div className="text-[11px] font-mono uppercase tracking-micro text-muted">{p.rank || 'Trooper'}{p.callsign ? ` · #${p.callsign}` : ''}</div>
                    </div>
                    <span className="font-serif text-[20px] font-semibold tabular-nums text-ink">{points}</span>
                    <span className="text-[9.5px] font-semibold uppercase tracking-micro text-muted w-8 text-right">pts</span>
                  </Link>
                </li>
              ))}
            </ol>
            {weekEntries.length === 0 && (
              <p className="text-[12px] text-muted mt-3">No activity logged this week yet.</p>
            )}

            {canLog && (
              <div className="mt-4 pt-4 border-t border-lineSoft/70 space-y-2.5">
                <div className="eyebrow">Log activity — Sgt and above</div>
                <div className="flex gap-2">
                  <select
                    className="input flex-1 min-w-0"
                    value={actForm.personnelId}
                    onChange={(e) => setActForm({ ...actForm, personnelId: e.target.value })}
                  >
                    <option value="">Select trooper…</option>
                    {eligibleTroopers.map((p) => (
                      <option key={p.id} value={p.id}>{p.fullName} — {p.rank}</option>
                    ))}
                  </select>
                  <input
                    type="number" min={1} step="1" placeholder="Pts"
                    className="input w-20"
                    value={actForm.points}
                    onChange={(e) => setActForm({ ...actForm, points: e.target.value })}
                  />
                  <button className="btn-ghost btn-sm shrink-0" onClick={logActivity} disabled={!actForm.personnelId || !(parseFloat(actForm.points) > 0)}>
                    Log
                  </button>
                </div>
                <input
                  className="input"
                  placeholder="Activity note (optional) — e.g. Served warrant, training qualification…"
                  value={actForm.note}
                  onChange={(e) => setActForm({ ...actForm, note: e.target.value })}
                />
              </div>
            )}
          </section>

          {/* Recent discipline */}
          <section>
            <SectionLabel right={<Link to="/discipline" className="link text-[12px] inline-flex items-center gap-1">Register <ArrowRight size={13} /></Link>}>
              Latest disciplinary entries
            </SectionLabel>
            <div className="card divide-y divide-lineSoft/70">
              {recentDiscipline.length === 0 && <EmptyState title="Register is clear" sub="No disciplinary records on file." />}
              {recentDiscipline.map((d) => {
                const p = personById(db, d.personnelId)
                return (
                  <div key={d.id} className="flex items-center gap-4 px-5 py-3">
                    <StatusChip status={d.severity} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium text-ink truncate">{d.actionType}</div>
                      <div className="text-[11.5px] text-muted truncate">{p?.fullName || 'Unknown'} · {formatDate(d.issuedOn)}</div>
                    </div>
                    <StatusChip status={d.status} />
                  </div>
                )
              })}
            </div>
          </section>

          {/* Subdivisions quick view chips */}
          <section className="card p-5">
            <SectionLabel>Quick facts</SectionLabel>
            <div className="grid grid-cols-2 gap-3 text-[12.5px]">
              <div className="rounded-lg bg-ivory/60 border border-lineSoft px-3.5 py-3">
                <div className="eyebrow mb-1">Records on file</div>
                <div className="font-serif text-[20px] font-semibold">{stats.total}</div>
              </div>
              <div className="rounded-lg bg-ivory/60 border border-lineSoft px-3.5 py-3">
                <div className="eyebrow mb-1">PARs logged</div>
                <div className="font-serif text-[20px] font-semibold">{stats.pars.total}</div>
              </div>
              <div className="rounded-lg bg-ivory/60 border border-lineSoft px-3.5 py-3">
                <div className="eyebrow mb-1">Discipline entries</div>
                <div className="font-serif text-[20px] font-semibold">{db.disciplinaryRecords.length}</div>
              </div>
              <div className="rounded-lg bg-ivory/60 border border-lineSoft px-3.5 py-3">
                <div className="eyebrow mb-1">Subdivisions</div>
                <div className="font-serif text-[20px] font-semibold">{db.subdivisions.length}</div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
