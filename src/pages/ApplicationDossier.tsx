import { useMemo, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useModuleTable } from '../lib/moduleDb'
import { usePermissions } from '../lib/permissions'
import { useAuth } from '../contexts/AuthContext'
import { useDatabase } from '../lib/store'
import {
  ApplicationRow, ApplicationInterviewRow, ApplicationReviewRow,
  ApplicantRestrictionRow, APPLICATION_STATUS_LABELS, ApplicationStatus,
  restrictionEligibleOn, restrictionStatus, RESTRICTION_DAYS,
} from '../types/recruitment'
import { Modal, Field, EmptyState, StatusChip, DefRow, GlideSelect } from '../components/ui'
import { formatDate } from '../lib/seed'
import { useToast } from '../lib/toast'
import FuseButton from '../components/FuseButton'
import { addCareerEvent } from '../lib/actions'
import {
  ArrowLeft, UserCheck, CalendarClock, MessageSquareQuote,
  GraduationCap, Ban, CheckCircle2, Clock,
} from 'lucide-react'

const OPEN_STATUSES: ApplicationStatus[] = ['submitted', 'under_review', 'awaiting_interview', 'interview_scheduled', 'interview_completed']

export default function ApplicationDossier() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { db, mutate } = useDatabase()
  const { can } = usePermissions()
  const { userProfile } = useAuth()

  const apps = useModuleTable<ApplicationRow>('applications')
  const interviews = useModuleTable<ApplicationInterviewRow>('application_interviews')
  const reviews = useModuleTable<ApplicationReviewRow>('application_reviews')
  const restrictions = useModuleTable<ApplicantRestrictionRow>('applicant_restrictions')

  const [tab, setTab] = useState<'overview' | 'interviews' | 'reviews'>('overview')
  const [interviewModal, setInterviewModal] = useState<'new' | ApplicationInterviewRow | null>(null)
  const [reviewModal, setReviewModal] = useState(false)
  const [decisionModal, setDecisionModal] = useState<'accept' | 'deny' | null>(null)
  const [statusPick, setStatusPick] = useState('')
  const flash = useToast()

  const app = apps.rows.find((a) => a.id === id)
  const appInterviews = interviews.rows.filter((i) => i.application_id === id)
    .sort((a, b) => (b.scheduled_at || b.created_at).localeCompare(a.scheduled_at || a.created_at))
  const appReviews = reviews.rows.filter((r) => r.application_id === id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
  const appRestriction = restrictions.rows.find((r) => r.application_id === id || (app?.discord_id && r.discord_id === app.discord_id))

  const canReview = can('applications.review')
  const canManage = can('applications.manage')
  const canEdit = canReview || canManage
  const isOpen = app ? OPEN_STATUSES.includes(app.status) : false
  const interviewer = app?.assigned_interviewer ? db?.personnel.find((x) => x.id === app.assigned_interviewer) : null
  const cadet = app?.cadet_id ? db?.personnel.find((x) => x.id === app.cadet_id) : null

  const officers = useMemo(() => db?.personnel.filter((x) => x.kind === 'officer' && x.status === 'Active') ?? [], [db])

  const saveStatus = async (status: ApplicationStatus) => {
    if (!app) return
    await apps.update(app.id, { status, updated_at: new Date().toISOString() })
    flash(`Status updated to ${APPLICATION_STATUS_LABELS[status]}.`)
  }

  const assignInterviewer = async (pid: string) => {
    if (!app) return
    await apps.update(app.id, { assigned_interviewer: pid, updated_at: new Date().toISOString() })
    flash('Interviewer assigned.')
  }

  const deny = async (reason: string) => {
    if (!app) return
    const now = new Date()
    const deniedOn = now.toISOString().slice(0, 10)
    const name = userProfile?.display_name || 'Staff'
    // 1. mark application denied
    await apps.update(app.id, {
      status: 'denied',
      final_decision: reason,
      decided_by: name,
      decided_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    // 2. create the 14-day reapplication restriction
    await restrictions.insert({
      application_id: app.id,
      applicant_name: app.applicant_name,
      discord_id: app.discord_id,
      denied_on: deniedOn,
      reason,
      issued_by: name,
      eligible_on: restrictionEligibleOn(deniedOn),
      active: true,
      notes: '',
      created_at: now.toISOString(),
    })
    setDecisionModal(null)
    flash(`Application denied · ${RESTRICTION_DAYS}-day reapplication restriction recorded.`)
  }

  const accept = async () => {
    if (!app || !db) return
    const name = userProfile?.display_name || 'Staff'
    const today = new Date().toISOString().slice(0, 10)
    const cadetId = `cad-${Date.now().toString(36)}`
    // create the cadet record + personnel file + opening history event
    mutate((d) => {
      d.personnel.push({
        id: cadetId, kind: 'cadet', callsign: '', fullName: app.applicant_name,
        rank: 'Cadet', position: 'Cadet', joinDate: today, status: 'Active',
        discord: app.discord_username ? `@${app.discord_username}` : '',
        email: '', phone: '', supervisorId: null,
        notes: `Converted from application ${app.id.slice(0, 8)}.`,
        sourceNotes: 'Recruitment conversion',
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      })
      d.cadetRecords.push({
        id: `cr-${Date.now().toString(36)}`, personnelId: cadetId, ftoId: null,
        startedOn: today, progress: 0, graduationDate: null, graduated: false,
      })
      addCareerEvent(d, cadetId, 'academy_enrollment', today, 'Enrolled in cadet program',
        `Accepted from application ${app.id.slice(0, 8)}${app.assigned_interviewer ? ` · interviewer ${interviewer?.fullName || app.assigned_interviewer}` : ''}.`,
        name, { authority: name })
    }, { actor: name, action: 'application.accept', entity: 'applications', entityId: app.id, summary: `Converted ${app.applicant_name} to cadet ${cadetId}` })
    await apps.update(app.id, {
      status: 'accepted', cadet_id: cadetId, decided_by: name,
      decided_at: new Date().toISOString(), final_decision: 'Accepted · converted to cadet',
      updated_at: new Date().toISOString(),
    })
    setDecisionModal(null)
    flash(`${app.applicant_name} converted to cadet ${cadetId}.`)
    navigate(`/personnel/${cadetId}`)
  }

  if (apps.loading) return <div className="text-[13px] text-muted py-16 text-center">Loading application…</div>
  if (!app) {
    return <EmptyState title="Application not found" sub="This application does not exist." action={<Link to="/applications" className="btn-primary">Back to applications</Link>} />
  }

  const responses = Object.entries(app.responses || {}).filter(([, v]) => v)

  return (
    <div className="max-w-4xl">
      <Link to="/applications" className="btn-ghost btn-sm mb-5 inline-flex"><ArrowLeft size={14} /> Applications</Link>

      {/* dossier header */}
      <div className="card p-6 mb-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="eyebrow mb-1">Applicant dossier</div>
            <h1 className="font-serif text-[28px] font-semibold tracking-tight">{app.applicant_name}</h1>
            <div className="flex items-center gap-3 mt-2 text-[13px] text-muted flex-wrap">
              {app.discord_username && <span className="font-mono">@{app.discord_username}</span>}
              {app.discord_id && <span className="font-mono text-[11px]">ID {app.discord_id}</span>}
              {app.region && <span>· {app.region}</span>}
              {app.timezone && <span>· {app.timezone}</span>}
              {app.age != null && <span>· Age {app.age}</span>}
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <StatusChip status={APPLICATION_STATUS_LABELS[app.status]} />
            <span className="text-[11px] text-muted">Applied {formatDate(app.applied_at?.slice(0, 10))}</span>
          </div>
        </div>

        {/* workflow bar */}
        {canEdit && isOpen && (
          <div className="mt-5 pt-4 border-t border-lineSoft flex flex-wrap items-center gap-3">
            <Field label="Set status">
              <GlideSelect
                className="w-52"
                options={Object.entries(APPLICATION_STATUS_LABELS).map(([k, v]) => ({ value: k, label: v }))}
                value={statusPick || app.status}
                onChange={(v) => { setStatusPick(v); void saveStatus(v as ApplicationStatus) }}
              />
            </Field>
            <Field label="Interviewer">
              <GlideSelect
                className="w-52"
                searchable
                options={[{ value: '', label: '· Unassigned ·' }, ...officers.map((o) => ({ value: o.id, label: `${o.fullName} (#${o.callsign || '·'})` }))]}
                value={app.assigned_interviewer}
                onChange={(v) => void assignInterviewer(v)}
              />
            </Field>
            <div className="ml-auto flex gap-2">
              <button className="btn-ghost btn-sm" onClick={() => setInterviewModal('new')}><CalendarClock size={13} /> Add interview</button>
              <button className="btn-ghost btn-sm" onClick={() => setReviewModal(true)}><MessageSquareQuote size={13} /> Add review</button>
              <button className="btn-primary btn-sm" onClick={() => setDecisionModal('accept')}><CheckCircle2 size={13} /> Accept</button>
              <button className="btn-ghost btn-sm text-brick" onClick={() => setDecisionModal('deny')}><Ban size={13} /> Deny</button>
            </div>
          </div>
        )}
        {app.cadet_id && (
          <div className="mt-4 rounded-lg bg-sageSoft/60 border border-sage/20 px-4 py-3 text-[12.5px] text-sage flex items-center gap-2">
            <GraduationCap size={14} />
            Converted to cadet {cadet ? <Link to={`/personnel/${cadet.id}`} className="font-medium underline">{cadet.fullName}</Link> : app.cadet_id}
            {app.decided_by ? ` · decided by ${app.decided_by} ${app.decided_at ? formatDate(app.decided_at.slice(0, 10)) : ''}` : ''}
          </div>
        )}
        {app.status === 'denied' && appRestriction && (
          <div className="mt-4 rounded-lg bg-amberSoft/60 border border-amber/20 px-4 py-3 text-[12.5px] text-amber flex items-center gap-2">
            <Clock size={14} />
            Denied {formatDate(appRestriction.denied_on)} · reapplication {restrictionStatus(appRestriction) === 'Active Restriction' ? `eligible ${formatDate(appRestriction.eligible_on)}` : 'eligible now'}.
          </div>
        )}
      </div>

      {/* tabs */}
      <div className="flex gap-1 mb-5 border-b border-lineSoft">
        {([['overview', 'Application', UserCheck], ['interviews', `Interviews (${appInterviews.length})`, CalendarClock], ['reviews', `Reviews (${appReviews.length})`, MessageSquareQuote]] as const).map(([id, label, Icon]: any) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-[12.5px] font-medium rounded-t-lg border border-b-0 transition-colors ${
              tab === id ? 'bg-surface border-lineSoft text-ink shadow-sm -mb-px' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-5">
          <section className="card p-6">
            <div className="eyebrow mb-4">Application responses</div>
            {responses.length === 0 ? (
              <div className="text-[13px] text-muted">No responses recorded.</div>
            ) : (
              <div className="space-y-4">
                {responses.map(([q, a]) => (
                  <div key={q}>
                    <div className="text-[12px] font-medium text-muted mb-1">{q}</div>
                    <div className="text-[13.5px] text-inkSoft whitespace-pre-wrap">{a}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="card p-6">
            <div className="eyebrow mb-4">Details</div>
            <DefRow label="Interviewer" value={interviewer ? `${interviewer.fullName} (#${interviewer.callsign || '·'})` : app.assigned_interviewer || '·'} />
            <DefRow label="Applied" value={formatDate(app.applied_at?.slice(0, 10))} />
            <DefRow label="Decision" value={app.final_decision || '·'} />
            {app.decided_by && <DefRow label="Decided by" value={`${app.decided_by} · ${app.decided_at ? formatDate(app.decided_at.slice(0, 10)) : ''}`} />}
          </section>
        </div>
      )}

      {tab === 'interviews' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <div className="eyebrow">Interview history</div>
            {canEdit && isOpen && <button className="btn-ghost btn-sm" onClick={() => setInterviewModal('new')}><CalendarClock size={13} /> Add interview</button>}
          </div>
          {appInterviews.length === 0 ? (
            <EmptyState title="No interviews" sub="Scheduled and completed interviews will appear here." />
          ) : (
            <div className="space-y-3">
              {appInterviews.map((i) => (
                <div key={i.id} className="paper-doc rounded-xl p-5">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div>
                      <div className="font-semibold text-ink text-[14px]">{i.interviewer_name || 'Interview'}</div>
                      <div className="text-[12px] text-muted mt-1">
                        {i.scheduled_at ? `Scheduled ${formatDate(i.scheduled_at.slice(0, 10))}` : 'Unscheduled'}
                        {i.completed_at ? ` · completed ${formatDate(i.completed_at.slice(0, 10))}` : ''}
                      </div>
                    </div>
                    {i.result && <StatusChip status={i.result} />}
                    {canEdit && <button className="btn-ghost btn-sm" onClick={() => setInterviewModal(i)}><MessageSquareQuote size={12} /> Edit</button>}
                  </div>
                  {i.notes && <p className="text-[13px] text-inkSoft mt-2.5 leading-relaxed whitespace-pre-wrap">{i.notes}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'reviews' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <div className="eyebrow">Reviewer comments</div>
            {canEdit && <button className="btn-ghost btn-sm" onClick={() => setReviewModal(true)}><MessageSquareQuote size={13} /> Add review</button>}
          </div>
          {appReviews.length === 0 ? (
            <EmptyState title="No reviews" sub="Reviewer scores and comments will appear here." />
          ) : (
            <div className="space-y-3">
              {appReviews.map((r) => (
                <div key={r.id} className="paper-doc rounded-xl p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-semibold text-ink text-[14px]">{r.reviewer_name || 'Reviewer'}</div>
                    <div className="flex items-center gap-2">
                      {r.rating != null && <span className="text-[12px] text-amber font-medium">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>}
                      <span className="text-[11px] text-muted">{formatDate(r.created_at?.slice(0, 10))}</span>
                    </div>
                  </div>
                  {r.comments && <p className="text-[13px] text-inkSoft mt-2 leading-relaxed whitespace-pre-wrap">{r.comments}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* modals */}
      <InterviewModal
        open={interviewModal !== null}
        initial={interviewModal === 'new' ? null : interviewModal}
        defaultInterviewer={app.assigned_interviewer}
        actor={userProfile?.display_name || 'Interviewer'}
        onClose={() => setInterviewModal(null)}
        onSave={async (row) => {
          if (interviewModal && interviewModal !== 'new') await interviews.update(interviewModal.id, row)
          else await interviews.insert({ ...row, application_id: app.id, created_at: new Date().toISOString() } as any)
          // first completed interview advances status if still early-stage
          if (!interviewModal || interviewModal === 'new') {
            if (row.completed_at && ['submitted', 'under_review', 'awaiting_interview', 'interview_scheduled'].includes(app.status)) {
              await apps.update(app.id, { status: 'interview_completed', updated_at: new Date().toISOString() })
            }
          }
          setInterviewModal(null)
          flash('Interview saved.')
        }}
      />
      <ReviewModal
        open={reviewModal}
        actor={userProfile?.display_name || 'Reviewer'}
        onClose={() => setReviewModal(false)}
        onSave={async (rating, comments) => {
          await reviews.insert({
            application_id: app.id, reviewer_name: userProfile?.display_name || 'Reviewer',
            rating, comments, created_at: new Date().toISOString(),
          })
          setReviewModal(false)
          flash('Review recorded.')
        }}
      />
      <DecisionModal
        kind={decisionModal}
        applicant={app.applicant_name}
        onClose={() => setDecisionModal(null)}
        onConfirm={(reason) => decisionModal === 'accept' ? accept() : deny(reason)}
      />


    </div>
  )
}

function InterviewModal({ open, initial, defaultInterviewer, actor, onClose, onSave }: {
  open: boolean; initial: ApplicationInterviewRow | null; defaultInterviewer: string
  actor: string; onClose: () => void
  onSave: (row: Partial<ApplicationInterviewRow>) => Promise<void>
}) {
  const { db } = useDatabase()
  const [f, setF] = useState({
    interviewer_name: actor, scheduled_at: '', completed_at: '', result: '', notes: '',
  })
  const [loaded, setLoaded] = useState(false)
  if (open && !loaded) {
    setLoaded(true)
    if (initial) {
      setF({
        interviewer_name: initial.interviewer_name, scheduled_at: initial.scheduled_at?.slice(0, 16) || '',
        completed_at: initial.completed_at?.slice(0, 16) || '', result: initial.result, notes: initial.notes,
      })
    } else {
      const person = db?.personnel.find((x) => x.id === defaultInterviewer)
      setF({ interviewer_name: person?.fullName || actor, scheduled_at: '', completed_at: '', result: '', notes: '' })
    }
  }
  if (!open && loaded) setLoaded(false)

  const submit = () => onSave({
    interviewer_name: f.interviewer_name,
    scheduled_at: f.scheduled_at ? new Date(f.scheduled_at).toISOString() : null,
    completed_at: f.completed_at ? new Date(f.completed_at).toISOString() : null,
    result: f.result,
    notes: f.notes,
  })

  return (
    <Modal open={open} onClose={onClose} title={initial ? 'Edit interview' : 'Schedule interview'} wide>
      <div className="space-y-4">
        <Field label="Interviewer"><input className="input" value={f.interviewer_name} onChange={(e) => setF({ ...f, interviewer_name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Scheduled"><input type="datetime-local" className="input" value={f.scheduled_at} onChange={(e) => setF({ ...f, scheduled_at: e.target.value })} /></Field>
          <Field label="Completed"><input type="datetime-local" className="input" value={f.completed_at} onChange={(e) => setF({ ...f, completed_at: e.target.value })} /></Field>
        </div>
        <Field label="Result">
          <GlideSelect
            options={[{ value: '', label: '· Pending ·' }, { value: 'Passed', label: 'Passed' }, { value: 'Failed', label: 'Failed' }, { value: 'No Show', label: 'No Show' }]}
            value={f.result}
            onChange={(v) => setF({ ...f, result: v })}
          />
        </Field>
        <Field label="Notes"><textarea className="input min-h-[90px]" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Interview observations…" /></Field>
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={submit}>Save interview</button>
        </div>
      </div>
    </Modal>
  )
}

function ReviewModal({ open, actor, onClose, onSave }: {
  open: boolean; actor: string; onClose: () => void
  onSave: (rating: number | null, comments: string) => Promise<void>
}) {
  const [rating, setRating] = useState<number | null>(null)
  const [comments, setComments] = useState('')
  void actor
  return (
    <Modal open={open} onClose={onClose} title="Add review">
      <div className="space-y-4">
        <Field label="Rating">
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} onClick={() => setRating(rating === n ? null : n)}
                className={`w-9 h-9 rounded-lg border text-[15px] transition-colors ${rating && rating >= n ? 'bg-amberSoft border-amber/40 text-amber' : 'border-lineSoft text-muted hover:bg-ivory'}`}>
                ★
              </button>
            ))}
          </div>
        </Field>
        <Field label="Comments"><textarea className="input min-h-[100px]" value={comments} onChange={(e) => setComments(e.target.value)} placeholder="Assessment notes…" /></Field>
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={() => onSave(rating, comments)}>Save review</button>
        </div>
      </div>
    </Modal>
  )
}

function DecisionModal({ kind, applicant, onClose, onConfirm }: {
  kind: 'accept' | 'deny' | null; applicant: string; onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  if (!kind) return null
  const isAccept = kind === 'accept'
  return (
    <Modal open={!!kind} onClose={onClose} title={isAccept ? `Accept ${applicant}?` : `Deny ${applicant}?`}>
      <div className="space-y-4">
        {isAccept ? (
          <p className="text-[13.5px] text-inkSoft leading-relaxed">
            This will convert the applicant into a cadet record, preserve the full application
            history, and link the two records. The original application is retained.
          </p>
        ) : (
          <>
            <p className="text-[13.5px] text-inkSoft leading-relaxed">
              Denying this application records a <b>{RESTRICTION_DAYS}-day reapplication restriction</b>.
              The applicant cannot reapply until the eligibility date.
            </p>
            <Field label="Reason for denial *">
              <textarea className="input min-h-[80px]" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Recorded on the restriction and application…" />
            </Field>
          </>
        )}
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          {isAccept ? (
            <button className="btn-primary" onClick={() => onConfirm(reason)}>
              Accept &amp; convert to cadet
            </button>
          ) : (
            <FuseButton
              size="sm"
              radius={8}
              label="Deny application"
              doneLabel="Denied"
              undoLabel="Undo"
              icon={<Ban size={13} />}
              color="rgb(var(--c-brick))"
              background="rgb(var(--c-brickSoft))"
              fuseColor="rgb(var(--c-brick))"
              fuse="bottom"
              fuseThickness={2}
              undoWindow={2500}
              commitOn="fuseEnd"
              disabled={!reason.trim()}
              onCommit={() => onConfirm(reason)}
            />
          )}
        </div>
      </div>
    </Modal>
  )
}
