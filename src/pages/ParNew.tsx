import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useDatabase } from '../lib/store'
import { useAuth } from '../contexts/AuthContext'
import { PageHeader, Field, StatusChip } from '../components/ui'
import { personById, subdivisionsOf } from '../lib/seed'
import { createPar } from '../lib/actions'
import { isDevelopmentMode, supabase } from '../lib/supabase'
import { ParTabs } from './Pars'
import {
  ParType, PAR_TYPE_LABELS, ELEVATED_PAR_TYPES, can, Personnel,
} from '../types'
import { Paperclip, Plus, X, AlertTriangle, Umbrella, ArrowLeftRight, LogOut, TrendingUp, TrendingDown, UserX, FileText } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const TYPE_BLURB: Record<ParType, string> = {
  loa: 'Request a leave of absence with defined start and expected return dates.',
  transfer: 'Request reassignment to a different subdivision or duty.',
  resignation: 'Submit a voluntary separation from service.',
  promotion: 'Recommend a rank advancement for a sworn member.',
  demotion: 'Recommend a rank reduction, typically tied to conduct or performance.',
  termination: 'Request involuntary separation. Restricted to command authority.',
  other: 'Any other personnel action not covered by standard categories.',
}

const TYPE_ICON: Record<ParType, LucideIcon> = {
  loa: Umbrella,
  transfer: ArrowLeftRight,
  resignation: LogOut,
  promotion: TrendingUp,
  demotion: TrendingDown,
  termination: UserX,
  other: FileText,
}

function FieldGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{children}</div>
}

export default function ParNew() {
  const { db, mutate } = useDatabase()
  const { role, userProfile, personnelId } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const presetType = (params.get('type') as ParType) || 'loa'

  const [type, setType] = useState<ParType>(presetType)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('')
  const [comments, setComments] = useState('')
  const [attachments, setAttachments] = useState<Array<{ name: string; size: string; uploadedAt: string }>>([])
  const [attName, setAttName] = useState('')
  const [error, setError] = useState('')

  // PARs are always for the requester · subject = own linked personnel file.
  // Falls back to matching the profile display name when personnel_id isn't set.
  const subject: Personnel | undefined = useMemo(() => {
    if (!db) return undefined
    if (personnelId) return personById(db, personnelId)
    const name = userProfile?.display_name?.trim().toLowerCase()
    return name ? db.personnel.find((p) => p.fullName.trim().toLowerCase() === name) : undefined
  }, [db, personnelId, userProfile?.display_name])
  const ranks = useMemo(() => {
    if (!db) return []
    const set = new Set(db.personnel.map((p) => p.rank).filter(Boolean))
    ;['Cadet', 'Officer', 'Trooper', 'Detective', 'Sergeant', 'Lieutenant', 'Captain', 'Commander', 'Assistant Chief', 'Deputy Chief', 'Chief'].forEach((r) => set.add(r))
    return [...set].sort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db])

  const terminationRestricted = type === 'termination' && !can(role, 'par.review')

  // Cadets may only request transfer, resignation, or other (phase extensions).
  const cadetSubject = subject?.kind === 'cadet'
  const allowedTypes = useMemo(() => {
    if (!db) return [] as ParType[]
    const enabled = (Object.keys(PAR_TYPE_LABELS) as ParType[]).filter((t) => db.settings.parTypesEnabled.includes(t))
    return cadetSubject ? enabled.filter((t) => ['transfer', 'resignation', 'other'].includes(t)) : enabled
  }, [db, cadetSubject])
  useEffect(() => {
    if (cadetSubject && !allowedTypes.includes(type)) {
      setType(allowedTypes[0] || 'other')
      setFields({})
    }
  }, [cadetSubject, allowedTypes, type])

  const set = (k: string, v: string) => setFields((f) => ({ ...f, [k]: v }))

  const addAttachment = () => {
    if (!attName.trim()) return
    setAttachments((a) => [...a, { name: attName.trim(), size: '·', uploadedAt: new Date().toISOString() }])
    setAttName('')
  }

  const valid = () => {
    if (!subject) return 'Your account is not linked to a personnel file · contact an administrator.'
    if (!reason.trim() && !fields.reason?.trim()) return 'A reason is required.'
    switch (type) {
      case 'loa':
        if (!fields.startDate) return 'Start date is required.'
        return ''
      case 'transfer':
        if (!fields.destination) return 'Destination is required.'
        return ''
      case 'resignation':
        if (!fields.effectiveDate) return 'Effective date is required.'
        return ''
      case 'promotion':
      case 'demotion':
        if (!fields.newRank) return 'Target rank is required.'
        return ''
      case 'termination':
        if (!can(role, 'par.review')) return 'Termination requests require High Command authority.'
        return ''
      default:
        return ''
    }
  }

  const submit = async (asDraft: boolean) => {
    const err = asDraft ? '' : valid()
    if (err) { setError(err); return }
    setError('')
    let parId = ''
    // refs are issued server-side · the client can't see other users' PARs (RLS)
    let refOverride: string | null = null
    if (!isDevelopmentMode && supabase) {
      try {
        const { data } = await supabase.rpc('next_par_ref')
        if (typeof data === 'string' && data) refOverride = data
      } catch { /* fall back to local numbering */ }
    }
    mutate((d) => {
      const par = createPar(d, {
        type,
        subjectId: subject?.id || '',
        requesterName: userProfile?.display_name || 'Staff',
        fields: { ...fields, reason: fields.reason || reason },
        reason,
        comments,
        attachments,
        submit: !asDraft,
      })
      if (refOverride) par.ref = refOverride
      parId = par.id
    }, {
      actor: userProfile?.display_name || 'System',
      action: asDraft ? 'par.draft' : 'par.submit',
      entity: 'pars',
      entityId: parId,
      summary: `${asDraft ? 'Drafted' : 'Submitted'} ${PAR_TYPE_LABELS[type]} for ${subject?.fullName || 'unknown'}`,
    })
    navigate(`/pars/${parId}`)
  }

  if (!db) return null

  const currentSubs = subject ? subdivisionsOf(db, subject.id).map((s) => s.name).join(', ') || 'None' : '·'

  return (
    <div className="max-w-3xl">
      <ParTabs active="request" />
      <PageHeader
        eyebrow="New Personnel Action Request"
        title="Request a personnel action"
        sub="Complete the structured form below. The request will be logged with a unique reference and routed for review."
      />

      {/* type selector · card picker */}
      <div className="eyebrow mb-2">1 · Request category</div>
      {cadetSubject && (
        <p className="text-[12px] text-muted mb-3">Cadet requests are limited to transfer, resignation, and other actions (e.g. training-phase extensions).</p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
        {allowedTypes.map((t) => {
          const Icon = TYPE_ICON[t]
          const active = type === t
          return (
            <button
              key={t}
              onClick={() => { setType(t); setFields({}); setError('') }}
              className={`text-left rounded-xl border p-4 transition-all ${
                active
                  ? 'border-navy bg-navyDeep text-paper shadow-md'
                  : 'border-line bg-surface text-inkSoft hover:border-muted hover:shadow-sm'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${active ? 'bg-paper/10 text-paper' : 'bg-ivory text-muted'}`}>
                  <Icon size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold leading-tight">{PAR_TYPE_LABELS[t]}</div>
                  {ELEVATED_PAR_TYPES.includes(t) && (
                    <div className={`text-[9.5px] uppercase tracking-micro mt-1 ${active ? 'text-paper/70' : 'text-amber'}`}>Elevated approval</div>
                  )}
                  <div className={`text-[11.5px] leading-snug mt-1.5 ${active ? 'text-paper/75' : 'text-muted'}`}>{TYPE_BLURB[t]}</div>
                </div>
              </div>
            </button>
          )
        })}
      </div>
      <div className="mb-7" />

      {terminationRestricted && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-brick/25 bg-brickSoft/60 px-4 py-3 text-[12.5px] text-brick">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
          Termination requests are restricted to High Command. You can save this as a draft, but only command authority may submit it for review.
        </div>
      )}

      {/* form */}
      <div className="card p-6 space-y-6">
        <div>
          <div className="eyebrow mb-3">2 · Requesting officer</div>
          {subject ? (
            <div className="rounded-xl border border-line bg-ivory/50 px-4 py-3.5">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <div className="text-[14px] font-semibold text-ink">{subject.fullName}</div>
                  <div className="text-[12px] text-muted">#{subject.callsign || '·'} · {subject.rank || 'Unranked'}{subject.position ? ` · ${subject.position}` : ''}</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusChip status={subject.status} />
                  <span className="chip bg-surface text-muted border border-line">{currentSubs}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-brick/25 bg-brickSoft/60 px-4 py-3 text-[12.5px] text-brick">
              Your account is not linked to a personnel file, so a request cannot be filed. Contact an administrator to link your account.
            </div>
          )}
        </div>

        {/* dynamic fields */}
        <div>
          <div className="eyebrow mb-3">3 · Request specifics</div>
          <FieldGrid>
            {type === 'loa' && (<>
              <Field label="Requested start date *"><input type="date" className="input" value={fields.startDate || ''} onChange={(e) => set('startDate', e.target.value)} /></Field>
              <Field label="Expected return date"><input type="date" className="input" value={fields.returnDate || ''} onChange={(e) => set('returnDate', e.target.value)} /></Field>
            </>)}
            {type === 'transfer' && (<>
              <Field label="Current subdivision"><input className="input bg-ivory/50" value={currentSubs} disabled /></Field>
              <Field label="Requested destination *">
                <input className="input" list="sub-list" value={fields.destination || ''} onChange={(e) => set('destination', e.target.value)} placeholder="Subdivision or unit" />
                <datalist id="sub-list">{db.subdivisions.map((s) => <option key={s.id} value={s.name} />)}</datalist>
              </Field>
              <Field label="Requested role"><input className="input" value={fields.newRole || ''} onChange={(e) => set('newRole', e.target.value)} placeholder="e.g. Member, Detective" /></Field>
            </>)}
            {type === 'resignation' && (
              <Field label="Effective date *"><input type="date" className="input" value={fields.effectiveDate || ''} onChange={(e) => set('effectiveDate', e.target.value)} /></Field>
            )}
            {(type === 'promotion' || type === 'demotion') && (<>
              <Field label="Current rank"><input className="input bg-ivory/50" value={subject?.rank || '·'} disabled /></Field>
              <Field label={type === 'promotion' ? 'Recommended rank *' : 'Proposed rank *'}>
                <select className="input" value={fields.newRank || ''} onChange={(e) => set('newRank', e.target.value)}>
                  <option value="">Select rank…</option>
                  {ranks.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </Field>
              {type === 'promotion' && (
                <>
                  <Field label="Recommending supervisor">
                    <select className="input" value={fields.supervisor || ''} onChange={(e) => set('supervisor', e.target.value)}>
                      <option value="">·</option>
                      {db.personnel.filter((p) => p.status === 'Active' && p.id !== personnelId).map((p) => <option key={p.id} value={p.fullName}>{p.fullName} (#{p.callsign})</option>)}
                    </select>
                  </Field>
                  <Field label="Performance notes"><input className="input" value={fields.performanceNotes || ''} onChange={(e) => set('performanceNotes', e.target.value)} /></Field>
                </>
              )}
              {type === 'demotion' && (
                <Field label="Relevant record references"><input className="input" value={fields.records || ''} onChange={(e) => set('records', e.target.value)} placeholder="e.g. DR-12, IA-2026-03" /></Field>
              )}
            </>)}
            {type === 'termination' && (<>
              <Field label="Submitting authority"><input className="input" value={fields.authority || ''} onChange={(e) => set('authority', e.target.value)} placeholder="e.g. Chief of Police" /></Field>
              <Field label="Effective date"><input type="date" className="input" value={fields.effectiveDate || ''} onChange={(e) => set('effectiveDate', e.target.value)} /></Field>
            </>)}
            {type === 'other' && (
              <Field label="Action details"><input className="input" value={fields.details || ''} onChange={(e) => set('details', e.target.value)} placeholder="Describe the requested action" /></Field>
            )}
            <div className="md:col-span-2">
              <Field label="Reason *">
                <textarea className="input min-h-[76px]" value={fields.reason ?? reason} onChange={(e) => { set('reason', e.target.value); setReason(e.target.value) }} placeholder="Grounds for this request…" />
              </Field>
            </div>
            <div className="md:col-span-2">
              <Field label="Additional comments"><textarea className="input min-h-[60px]" value={comments} onChange={(e) => setComments(e.target.value)} /></Field>
            </div>
          </FieldGrid>
        </div>

        {/* attachments */}
        <div>
          <div className="eyebrow mb-3">4 · Supporting documents</div>
          <div className="flex gap-2 mb-3">
            <input className="input" value={attName} onChange={(e) => setAttName(e.target.value)} placeholder="Document name or reference…" onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addAttachment())} />
            <button type="button" className="btn-ghost shrink-0" onClick={addAttachment}><Plus size={14} /> Add</button>
          </div>
          {attachments.length > 0 && (
            <div className="space-y-1.5">
              {attachments.map((a, i) => (
                <div key={i} className="flex items-center gap-2 text-[12.5px] bg-ivory/60 border border-lineSoft rounded-lg px-3 py-2">
                  <Paperclip size={13} className="text-muted" />
                  <span className="flex-1 truncate">{a.name}</span>
                  <button onClick={() => setAttachments((x) => x.filter((_, j) => j !== i))} className="text-muted hover:text-brick"><X size={13} /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        {error && <div className="text-[12.5px] text-brick bg-brickSoft/60 border border-brick/20 rounded-lg px-3.5 py-2.5">{error}</div>}

        <div className="flex items-center justify-between pt-2 border-t border-lineSoft">
          <div className="text-[11.5px] text-muted">Requesting as <b className="text-inkSoft">{userProfile?.display_name || 'Staff'}</b> · {ROLE_FALLBACK(role)}</div>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={() => navigate('/pars')}>Cancel</button>
            <button className="btn-ghost" onClick={() => submit(true)}>Save draft</button>
            <button className="btn-primary" onClick={() => submit(false)} disabled={terminationRestricted && !can(role, 'par.review')}>
              Submit for review
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function ROLE_FALLBACK(role: string) {
  return role.replace(/_/g, ' ')
}
