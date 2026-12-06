import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import gsap from 'gsap'
import { useDatabase } from '../lib/store'
import { useAuth } from '../contexts/AuthContext'
import {
  personById, subdivisionsOf, leadershipOf, eventsFor, disciplineFor,
  parsFor, documentsFor, trainingFor, formatDate, todayISO,
} from '../lib/seed'
import {
  updatePersonnel, addCareerEvent, addDisciplinaryRecord, addDocument,
  addTrainingRecord, updateCadetRecord, graduateCadet, addMember, removeMember,
  appointLeader, removeLeader, createPar,
} from '../lib/actions'
import {
  Personnel, CareerEventType, CAREER_EVENT_LABELS, PAR_TYPE_LABELS, ParType,
  Subdivision, can, ROLE_LABELS,
} from '../types'
import { StatusChip, Field, Modal, Drawer, EmptyState, DefRow } from '../components/ui'
import {
  ArrowLeft, Pencil, Plus, FileText, GraduationCap, Network, Scale,
  History, Stamp, ShieldCheck, Paperclip,
} from 'lucide-react'

type Section = 'overview' | 'career' | 'organization' | 'discipline' | 'documents' | 'pars' | 'cadet'

const SECTIONS: Array<{ id: Section; label: string; icon: any }> = [
  { id: 'overview', label: 'Personal record', icon: ShieldCheck },
  { id: 'organization', label: 'Assignment & units', icon: Network },
  { id: 'career', label: 'Career history', icon: History },
  { id: 'discipline', label: 'Disciplinary record', icon: Scale },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'pars', label: 'Action requests', icon: Stamp },
]

// ─── small building blocks ───────────────────────────────────────────────────

function Avatar({ name, size = 64 }: { name: string; size?: number }) {
  const initials = name.split(' ').map((n) => n[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
  return (
    <div
      className="rounded-full bg-navyDeep text-paper font-serif font-semibold flex items-center justify-center shrink-0 border-2 border-sand"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials || '?'}
    </div>
  )
}

function TimelineEvent({ e, db }: { e: ReturnType<typeof eventsFor>[number]; db: any }) {
  void db
  return (
    <div className="flex gap-4">
      <div className="flex flex-col items-center">
        <div className="w-2.5 h-2.5 rounded-full bg-accent ring-4 ring-accentSoft mt-1.5 shrink-0" />
        <div className="w-px flex-1 bg-line" />
      </div>
      <div className="pb-6 min-w-0">
        <div className="flex items-baseline gap-3 flex-wrap">
          <span className="font-medium text-ink text-[14px]">{e.title}</span>
          <span className="text-[11px] font-mono text-muted">{formatDate(e.date)}</span>
        </div>
        {e.description && <div className="text-[12.5px] text-muted mt-0.5">{e.description}</div>}
        <div className="text-[10.5px] uppercase tracking-micro text-muted/70 mt-1">{CAREER_EVENT_LABELS[e.type as CareerEventType] || e.type}</div>
      </div>
    </div>
  )
}

// ─── edit personnel drawer ───────────────────────────────────────────────────

function EditPersonnelDrawer({ open, onClose, p }: { open: boolean; onClose: () => void; p: Personnel }) {
  const { db, mutate } = useDatabase()
  const { userProfile } = useAuth()
  const [form, setForm] = useState({ ...p })
  useEffect(() => { if (open) setForm({ ...p }) }, [open, p])

  const save = () => {
    mutate((d) => {
      updatePersonnel(d, p.id, {
        callsign: form.callsign, fullName: form.fullName, rank: form.rank,
        position: form.position, joinDate: form.joinDate, status: form.status,
        discord: form.discord, email: form.email, phone: form.phone,
        supervisorId: form.supervisorId, notes: form.notes,
      })
    }, { actor: userProfile?.display_name || 'System', action: 'personnel.update', entity: 'personnel', entityId: p.id, summary: `Updated record for ${p.fullName}` })
    onClose()
  }

  const supervisors = db?.personnel.filter((x) => x.id !== p.id && x.status === 'Active') ?? []

  return (
    <Drawer open={open} onClose={onClose} title={`Edit file — ${p.fullName}`}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Full name"><input className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
          <Field label="Callsign"><input className="input" value={form.callsign} onChange={(e) => setForm({ ...form, callsign: e.target.value })} /></Field>
          <Field label="Rank"><input className="input" value={form.rank} onChange={(e) => setForm({ ...form, rank: e.target.value })} /></Field>
          <Field label="Position"><input className="input" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} /></Field>
          <Field label="Date joined"><input type="date" className="input" value={form.joinDate || ''} onChange={(e) => setForm({ ...form, joinDate: e.target.value || null })} /></Field>
          <Field label="Status">
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as any })}>
              {['Active', 'LOA', 'Suspended', 'Inactive', 'Cadet', 'Graduated', 'Unknown'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Discord"><input className="input" value={form.discord} onChange={(e) => setForm({ ...form, discord: e.target.value })} /></Field>
          <Field label="Email"><input className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Phone"><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Supervisor">
            <select className="input" value={form.supervisorId || ''} onChange={(e) => setForm({ ...form, supervisorId: e.target.value || null })}>
              <option value="">— None —</option>
              {supervisors.map((s) => <option key={s.id} value={s.id}>{s.fullName} (#{s.callsign})</option>)}
            </select>
          </Field>
        </div>
        <Field label="Internal notes"><textarea className="input min-h-[90px]" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        <Field label="Source notes"><input className="input" value={form.sourceNotes} onChange={(e) => setForm({ ...form, sourceNotes: e.target.value })} /></Field>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={save}>Save changes</button>
        </div>
      </div>
    </Drawer>
  )
}

// ─── add-record modals ───────────────────────────────────────────────────────

function AddEventModal({ open, onClose, personnelId }: { open: boolean; onClose: () => void; personnelId: string }) {
  const { mutate } = useDatabase()
  const { userProfile } = useAuth()
  const [f, setF] = useState({ type: 'other' as CareerEventType, date: todayISO(), title: '', description: '' })
  const submit = () => {
    if (!f.title.trim()) return
    mutate((d) => addCareerEvent(d, personnelId, f.type, f.date, f.title, f.description, userProfile?.display_name || null),
      { actor: userProfile?.display_name || 'System', action: 'career.add', entity: 'career_events', entityId: personnelId, summary: `Recorded ${f.title}` })
    onClose(); setF({ type: 'other', date: todayISO(), title: '', description: '' })
  }
  return (
    <Modal open={open} onClose={onClose} title="Record personnel action">
      <div className="space-y-4">
        <Field label="Type">
          <select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as CareerEventType })}>
            {Object.entries(CAREER_EVENT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Date"><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Title"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Promoted to Sergeant" /></Field>
        <Field label="Description"><textarea className="input min-h-[70px]" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={submit} disabled={!f.title.trim()}>Record</button></div>
      </div>
    </Modal>
  )
}

function AddDisciplineModal({ open, onClose, personnelId, issuedBy }: { open: boolean; onClose: () => void; personnelId: string; issuedBy: string }) {
  const { mutate } = useDatabase()
  const { userProfile } = useAuth()
  const [f, setF] = useState({ actionType: 'Written Warning', severity: 'Moderate', issuedOn: todayISO(), description: '', notes: '', status: 'Active' })
  const submit = () => {
    if (!f.description.trim()) return
    mutate((d) => addDisciplinaryRecord(d, { ...f, personnelId, severity: f.severity as any, status: f.status as any, issuedBy: userProfile?.display_name || issuedBy }),
      { actor: userProfile?.display_name || 'System', action: 'discipline.add', entity: 'disciplinary_records', entityId: personnelId, summary: `Recorded ${f.actionType}` })
    onClose(); setF({ actionType: 'Written Warning', severity: 'Moderate', issuedOn: todayISO(), description: '', notes: '', status: 'Active' })
  }
  return (
    <Modal open={open} onClose={onClose} title="New disciplinary entry">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Action type">
            <select className="input" value={f.actionType} onChange={(e) => setF({ ...f, actionType: e.target.value })}>
              {['Verbal Warning', 'Written Warning', 'Strike', 'Suspension', 'IA Case', 'Other'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Severity">
            <select className="input" value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value as any })}>
              {['Minor', 'Moderate', 'Major', 'Critical'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Date"><input type="date" className="input" value={f.issuedOn} onChange={(e) => setF({ ...f, issuedOn: e.target.value })} /></Field>
          <Field label="Status">
            <select className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as any })}>
              {['Active', 'Appealed', 'Resolved', 'Overturned', 'Expired'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Description"><textarea className="input min-h-[80px]" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="What occurred…" /></Field>
        <Field label="Notes"><input className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={submit} disabled={!f.description.trim()}>Record</button></div>
      </div>
    </Modal>
  )
}

function AddDocumentModal({ open, onClose, personnelId }: { open: boolean; onClose: () => void; personnelId: string }) {
  const { mutate } = useDatabase()
  const { userProfile } = useAuth()
  const fileRef = useRef<HTMLInputElement>(null)
  const [f, setF] = useState({ name: '', kind: 'document' as any, notes: '', size: '—' })
  const pick = (file: File | undefined) => {
    if (!file) return
    setF((x) => ({ ...x, name: file.name, size: file.size > 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB` }))
  }
  const submit = () => {
    if (!f.name.trim()) return
    mutate((d) => addDocument(d, personnelId, f.name, f.kind, f.size, f.notes),
      { actor: userProfile?.display_name || 'System', action: 'document.add', entity: 'personnel_documents', entityId: personnelId, summary: `Attached ${f.name}` })
    onClose(); setF({ name: '', kind: 'document', notes: '', size: '—' })
  }
  return (
    <Modal open={open} onClose={onClose} title="Attach document">
      <div className="space-y-4">
        <div>
          <label className="label">File</label>
          <input ref={fileRef} type="file" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          <button className="btn-ghost w-full justify-center border-dashed" onClick={() => fileRef.current?.click()}>
            <Paperclip size={14} /> {f.name || 'Choose file…'}
          </button>
          {f.size !== '—' && <div className="text-[11px] text-muted mt-1">{f.size} — stored as a record reference</div>}
        </div>
        <Field label="Document name"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Performance review 2026" /></Field>
        <Field label="Category">
          <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            {['document', 'training', 'review', 'par', 'evidence', 'other'].map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
          </select>
        </Field>
        <Field label="Notes"><input className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={submit} disabled={!f.name.trim()}>Attach</button></div>
      </div>
    </Modal>
  )
}

function AddTrainingModal({ open, onClose, cadetId }: { open: boolean; onClose: () => void; cadetId: string }) {
  const { mutate } = useDatabase()
  const { userProfile } = useAuth()
  const [f, setF] = useState({ category: 'General', result: '', date: todayISO(), notes: '' })
  const submit = () => {
    mutate((d) => addTrainingRecord(d, cadetId, f.category, f.result, f.date, f.notes),
      { actor: userProfile?.display_name || 'System', action: 'training.add', entity: 'training_records', entityId: cadetId, summary: `Logged ${f.category} training` })
    onClose(); setF({ category: 'General', result: '', date: todayISO(), notes: '' })
  }
  return (
    <Modal open={open} onClose={onClose} title="Log training record">
      <div className="space-y-4">
        <Field label="Category"><input className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="e.g. Firearms qualification" /></Field>
        <Field label="Result"><input className="input" value={f.result} onChange={(e) => setF({ ...f, result: e.target.value })} placeholder="e.g. Qualified" /></Field>
        <Field label="Date"><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Notes"><input className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={submit}>Log</button></div>
      </div>
    </Modal>
  )
}

// ─── organization section ────────────────────────────────────────────────────

function OrganizationSection({ p, db, canEdit }: { p: Personnel; db: any; canEdit: boolean }) {
  const { mutate } = useDatabase()
  const { userProfile } = useAuth()
  const [addSub, setAddSub] = useState('')
  const [addRole, setAddRole] = useState('Member')
  const [leaderSub, setLeaderSub] = useState('')
  const [leaderTitle, setLeaderTitle] = useState('Commander')
  const [addSubOpen, setAddSubOpen] = useState(false)

  const memberships = subdivisionsOf(db, p.id)
  const leadership = leadershipOf(db, p.id)
  const supervisor = p.supervisorId ? personById(db, p.supervisorId) : null

  const audit = (action: string, summary: string) => ({ actor: userProfile?.display_name || 'System', action, entity: 'subdivision', entityId: p.id, summary })

  return (
    <div className="space-y-8">
      <section>
        <div className="eyebrow mb-3">Command structure</div>
        <div className="paper-doc rounded-xl p-6">
          <DefRow label="Current supervisor" value={supervisor ? `${supervisor.fullName} (#${supervisor.callsign})` : '—'} />
          <DefRow label="Position" value={p.position} />
          <DefRow label="Department" value={p.kind === 'cadet' ? 'Cadet Program' : 'SASP'} />
          <DefRow label="Employment status" value={<StatusChip status={p.status} dot />} />
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-3">
          <div className="eyebrow">Subdivision memberships</div>
          {canEdit && (
            <button className="btn-ghost btn-sm" onClick={() => setAddSubOpen(!addSubOpen)}>
              <Plus size={13} /> Manage
            </button>
          )}
        </div>
        {addSubOpen && canEdit && (
          <div className="card p-4 mb-4 flex flex-wrap items-end gap-3">
            <Field label="Subdivision">
              <select className="input w-44" value={addSub} onChange={(e) => setAddSub(e.target.value)}>
                <option value="">Select…</option>
                {db.subdivisions.map((s: Subdivision) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Role">
              <input className="input w-36" value={addRole} onChange={(e) => setAddRole(e.target.value)} placeholder="Member" />
            </Field>
            <button
              className="btn-primary btn-sm"
              disabled={!addSub}
              onClick={() => {
                mutate((d) => addMember(d, addSub, p.id, addRole), audit('subdivision.member.add', `Added ${p.fullName} to subdivision`))
                setAddSub(''); setAddRole('Member')
              }}
            >Add member</button>
          </div>
        )}
        {memberships.length === 0 ? (
          <div className="text-[13px] text-muted border border-dashed border-line rounded-xl px-4 py-6 text-center">No subdivision memberships on record.</div>
        ) : (
          <div className="card divide-y divide-lineSoft/70">
            {memberships.map((s) => {
              const m = s.members.find((x) => x.personnelId === p.id && !x.endedOn)!
              return (
                <div key={s.id} className="flex items-center gap-4 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-semibold text-ink">{s.name}</div>
                    <div className="text-[11.5px] text-muted">Role: {m.role} · since {formatDate(m.startedOn)}</div>
                  </div>
                  {canEdit && (
                    <button
                      className="btn-ghost btn-sm text-brick"
                      onClick={() => mutate((d) => removeMember(d, s.id, p.id), audit('subdivision.member.remove', `Removed ${p.fullName} from ${s.name}`))}
                    >End membership</button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section>
        <div className="eyebrow mb-3">Leadership appointments</div>
        {canEdit && (
          <div className="card p-4 mb-4 flex flex-wrap items-end gap-3">
            <Field label="Subdivision">
              <select className="input w-44" value={leaderSub} onChange={(e) => setLeaderSub(e.target.value)}>
                <option value="">Select…</option>
                {db.subdivisions.map((s: Subdivision) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Title">
              <select className="input w-44" value={leaderTitle} onChange={(e) => setLeaderTitle(e.target.value)}>
                {['Commander', 'Deputy Commander', 'Chief', 'Deputy Chief', 'Supervisor', 'Lead'].map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <button
              className="btn-primary btn-sm"
              disabled={!leaderSub}
              onClick={() => {
                mutate((d) => appointLeader(d, leaderSub, p.id, leaderTitle), audit('subdivision.leader.appoint', `Appointed ${p.fullName} as ${leaderTitle}`))
                setLeaderSub('')
              }}
            >Appoint</button>
          </div>
        )}
        {leadership.length === 0 ? (
          <div className="text-[13px] text-muted border border-dashed border-line rounded-xl px-4 py-6 text-center">No leadership appointments on record.</div>
        ) : (
          <div className="card divide-y divide-lineSoft/70">
            {leadership.map(({ subdivision, title }) => (
              <div key={`${subdivision.id}-${title}`} className="flex items-center gap-4 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-semibold text-ink">{title} — {subdivision.name}</div>
                </div>
                {canEdit && (
                  <button
                    className="btn-ghost btn-sm text-brick"
                    onClick={() => mutate((d) => removeLeader(d, subdivision.id, p.id, title), audit('subdivision.leader.remove', `Removed ${p.fullName} as ${title}`))}
                  >Remove</button>
                )}
              </div>
            ))}
          </div>
        )}
        <p className="text-[11.5px] text-muted mt-3">Leadership and membership are recorded independently — a leader is not automatically a member.</p>
      </section>
    </div>
  )
}

// ─── main dossier ────────────────────────────────────────────────────────────

export default function Dossier() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { db, mutate } = useDatabase()
  const { role, userProfile } = useAuth()

  const [section, setSection] = useState<Section>('overview')
  const [closing, setClosing] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const docRef = useRef<HTMLDivElement>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [eventOpen, setEventOpen] = useState(false)
  const [discOpen, setDiscOpen] = useState(false)
  const [docOpen, setDocOpen] = useState(false)
  const [trainOpen, setTrainOpen] = useState(false)

  const p = db ? personById(db, id) : undefined

  const sections = useMemo(() => {
    const base = [...SECTIONS]
    if (p?.kind === 'cadet') base.push({ id: 'cadet' as Section, label: 'Training file', icon: GraduationCap })
    return base
  }, [p])

  const canEdit = can(role, 'personnel.edit')
  const canDisc = can(role, 'discipline.manage')
  const canPar = can(role, 'par.submit')

  // opening choreography
  useEffect(() => {
    if (!p || !rootRef.current) return
    const ctx = gsap.context(() => {
      gsap.fromTo(rootRef.current, { opacity: 0 }, { opacity: 1, duration: 0.35 })
      gsap.fromTo(
        '.dossier-panel',
        { opacity: 0, y: 46, rotateX: 7, scale: 0.965, transformPerspective: 1400 },
        { opacity: 1, y: 0, rotateX: 0, scale: 1, duration: 0.65, ease: 'power3.out' }
      )
      gsap.fromTo('.dossier-tab', { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.05, delay: 0.25, ease: 'power2.out' })
    }, rootRef)
    return () => ctx.revert()
  }, [p?.id])

  // section transition
  useEffect(() => {
    if (!docRef.current) return
    gsap.fromTo(docRef.current, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' })
  }, [section])

  const close = () => {
    if (closing) return
    setClosing(true)
    gsap.to('.dossier-panel', {
      opacity: 0, y: 30, rotateX: 5, scale: 0.97, duration: 0.32, ease: 'power2.in',
      onComplete: () => navigate('/personnel'),
    })
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })

  if (!db) return null
  if (!p) {
    return (
      <div className="py-24 text-center">
        <EmptyState title="File not found" sub="This personnel record does not exist or has been removed." action={<Link to="/personnel" className="btn-primary">Back to archive</Link>} />
      </div>
    )
  }

  const events = eventsFor(db, p.id)
  const discipline = disciplineFor(db, p.id)
  const pars = parsFor(db, p.id)
  const docs = documentsFor(db, p.id)
  const training = trainingFor(db, p.id)
  const cadet = db.cadetRecords.find((c) => c.personnelId === p.id)
  const fto = cadet?.ftoId ? personById(db, cadet.ftoId) : null

  return (
    <div ref={rootRef} className="fixed inset-0 z-40 bg-paper/[0.97] backdrop-blur-sm overflow-y-auto">
      {/* subtle backdrop texture */}
      <div className="fixed inset-0 grain pointer-events-none" />

      <div className="relative max-w-[1200px] mx-auto px-6 py-6 min-h-full flex flex-col">
        {/* top bar */}
        <div className="flex items-center justify-between mb-5">
          <button onClick={close} className="btn-ghost btn-sm">
            <ArrowLeft size={14} /> Return to archive
          </button>
          <div className="flex items-center gap-2">
            <StatusChip status={p.status} dot />
            {canEdit && <button className="btn-ghost btn-sm" onClick={() => setEditOpen(true)}><Pencil size={13} /> Edit file</button>}
          </div>
        </div>

        {/* dossier sheet */}
        <div className="dossier-panel flex-1 bg-surface rounded-2xl border border-lineSoft shadow-dossier overflow-hidden flex flex-col min-h-[70vh]">
          {/* file header */}
          <div className="px-8 pt-7 pb-5 border-b border-lineSoft bg-gradient-to-b from-ivory/50 to-transparent">
            <div className="flex items-start gap-5 flex-wrap">
              <Avatar name={p.fullName} size={72} />
              <div className="min-w-0 flex-1">
                <div className="eyebrow mb-1">{p.kind === 'cadet' ? 'Cadet training file' : 'Sworn personnel file'} · #{p.callsign || '—'}</div>
                <h1 className="font-serif text-[30px] font-semibold tracking-tight leading-none">{p.fullName}</h1>
                <div className="flex items-center gap-3 mt-2.5 flex-wrap text-[13px] text-muted">
                  <span className="font-medium text-ink">{p.rank || 'Unranked'}</span>
                  {p.position && <><span className="text-line">·</span><span>{p.position}</span></>}
                  {p.joinDate && <><span className="text-line">·</span><span>Joined {formatDate(p.joinDate)}</span></>}
                  {p.discord && <><span className="text-line">·</span><span className="font-mono text-[12px]">{p.discord}</span></>}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-micro text-muted">Source</div>
                <div className="text-[12px] text-inkSoft mt-0.5">{p.sourceNotes || 'Manual entry'}</div>
              </div>
            </div>
          </div>

          {/* index tabs */}
          <div className="flex gap-1 px-6 pt-3 overflow-x-auto no-scrollbar border-b border-lineSoft bg-ivory/30">
            {sections.map((s) => (
              <button
                key={s.id}
                onClick={() => setSection(s.id)}
                className={`dossier-tab flex items-center gap-1.5 px-4 py-2.5 text-[12.5px] font-medium rounded-t-lg border border-b-0 transition-colors whitespace-nowrap ${
                  section === s.id
                    ? 'bg-surface border-lineSoft text-ink shadow-sm -mb-px relative z-10'
                    : 'border-transparent text-muted hover:text-ink hover:bg-surface/60'
                }`}
              >
                <s.icon size={13} />
                {s.label}
              </button>
            ))}
          </div>

          {/* document body */}
          <div ref={docRef} className="flex-1 px-8 py-7 overflow-y-auto">
            {section === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                <div className="lg:col-span-3 space-y-6">
                  <div className="paper-doc rounded-xl p-6">
                    <div className="eyebrow mb-4">Personal information</div>
                    <DefRow label="Full name" value={p.fullName} />
                    <DefRow label="Callsign / badge" value={p.callsign ? `#${p.callsign}` : '—'} />
                    <DefRow label="Rank" value={p.rank} />
                    <DefRow label="Date joined" value={formatDate(p.joinDate)} />
                    <DefRow label="Status" value={<StatusChip status={p.status} />} />
                    <DefRow label="Discord" value={p.discord ? <span className="font-mono">{p.discord}</span> : '—'} />
                    <DefRow label="Email" value={p.email || '—'} />
                    <DefRow label="Phone" value={p.phone || '—'} />
                  </div>
                  {p.notes && (
                    <div className="paper-doc rounded-xl p-6">
                      <div className="eyebrow mb-3">Internal notes</div>
                      <p className="text-[13.5px] text-inkSoft leading-relaxed whitespace-pre-wrap">{p.notes}</p>
                    </div>
                  )}
                </div>
                <div className="lg:col-span-2 space-y-6">
                  <div className="paper-doc rounded-xl p-6">
                    <div className="eyebrow mb-4">Record summary</div>
                    <DefRow label="Career events" value={events.length} />
                    <DefRow label="Disciplinary entries" value={discipline.length} />
                    <DefRow label="Action requests" value={pars.length} />
                    <DefRow label="Documents" value={docs.length} />
                    {p.kind === 'cadet' && <DefRow label="Training records" value={training.length} />}
                    <DefRow label="Last updated" value={formatDate(p.updatedAt?.slice(0, 10))} />
                  </div>
                  {discipline.some((d) => d.status === 'Active' && d.severity === 'Major' || d.severity === 'Critical') && (
                    <div className="rounded-xl border border-brick/25 bg-brickSoft/60 px-4 py-3 text-[12.5px] text-brick flex gap-2">
                      <Scale size={15} className="shrink-0 mt-0.5" />
                      This file contains active {discipline.filter((d) => d.status === 'Active' && (d.severity === 'Major' || d.severity === 'Critical')).length} major/critical disciplinary record(s).
                    </div>
                  )}
                </div>
              </div>
            )}

            {section === 'organization' && db && (
              <OrganizationSection p={p} db={db} canEdit={canEdit} />
            )}

            {section === 'career' && (
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="eyebrow">Chronological record</div>
                  {canEdit && <button className="btn-ghost btn-sm" onClick={() => setEventOpen(true)}><Plus size={13} /> Record action</button>}
                </div>
                {events.length === 0 ? (
                  <EmptyState title="No career events" sub="Personnel actions will be recorded here." />
                ) : (
                  <div className="max-w-2xl">{events.map((e) => <TimelineEvent key={e.id} e={e} db={db} />)}</div>
                )}
              </div>
            )}

            {section === 'discipline' && (
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="eyebrow">Disciplinary history</div>
                  {canDisc && <button className="btn-ghost btn-sm" onClick={() => setDiscOpen(true)}><Plus size={13} /> New entry</button>}
                </div>
                {discipline.length === 0 ? (
                  <EmptyState title="Clean record" sub="No disciplinary entries on file." />
                ) : (
                  <div className="space-y-3 max-w-3xl">
                    {discipline.map((d) => (
                      <div key={d.id} className="paper-doc rounded-xl p-5">
                        <div className="flex items-start justify-between gap-4 flex-wrap">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-ink text-[14px]">{d.actionType}</span>
                              <StatusChip status={d.severity} />
                              <StatusChip status={d.status} />
                            </div>
                            <div className="text-[12px] text-muted mt-1">{d.recordNumber} · issued {formatDate(d.issuedOn)} · by {d.issuedBy}</div>
                          </div>
                        </div>
                        {d.description && <p className="text-[13px] text-inkSoft mt-2.5 leading-relaxed">{d.description}</p>}
                        {d.notes && <p className="text-[12px] text-muted mt-2">Notes: {d.notes}</p>}
                        {d.appeal && (
                          <div className="mt-3 rounded-lg bg-amberSoft/60 border border-amber/20 px-3 py-2 text-[12px] text-amber">
                            Appeal filed {formatDate(d.appeal.filedOn)} — {d.appeal.outcome || 'pending'}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {section === 'documents' && (
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="eyebrow">Attached documents</div>
                  {canEdit && <button className="btn-ghost btn-sm" onClick={() => setDocOpen(true)}><Plus size={13} /> Attach</button>}
                </div>
                {docs.length === 0 ? (
                  <EmptyState title="No documents" sub="Personnel documents, reviews, and evidence will appear here." />
                ) : (
                  <div className="card divide-y divide-lineSoft/70 max-w-3xl">
                    {docs.map((d) => (
                      <div key={d.id} className="flex items-center gap-4 px-5 py-3.5">
                        <div className="w-9 h-9 rounded-lg bg-ivory border border-lineSoft flex items-center justify-center shrink-0">
                          <FileText size={15} className="text-accent" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-medium text-ink truncate">{d.name}</div>
                          <div className="text-[11.5px] text-muted">{d.kind} · {d.size} · {formatDate(d.uploadedAt?.slice(0, 10))}</div>
                          {d.notes && <div className="text-[11.5px] text-muted/80 truncate">{d.notes}</div>}
                        </div>
                        <span className="text-[10px] font-mono text-muted">{d.id.slice(0, 8)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {section === 'pars' && (
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="eyebrow">Personnel action requests</div>
                  {canPar && (
                    <button className="btn-primary btn-sm" onClick={() => {
                      const type: ParType = 'loa'
                      let parId = ''
                      mutate((d) => { parId = createPar(d, { type, subjectId: p.id, requesterName: userProfile?.display_name || 'Staff', fields: {}, reason: '', comments: '', attachments: [], submit: false }).id },
                        { actor: userProfile?.display_name || 'System', action: 'par.create', entity: 'pars', entityId: p.id, summary: `Drafted PAR for ${p.fullName}` })
                      navigate(`/pars/${parId}?edit=1`)
                    }}>
                      <Plus size={13} /> New PAR
                    </button>
                  )}
                </div>
                {pars.length === 0 ? (
                  <EmptyState title="No action requests" sub="PARs concerning this file will be listed here." />
                ) : (
                  <div className="card divide-y divide-lineSoft/70 max-w-3xl">
                    {pars.map((par) => (
                      <Link key={par.id} to={`/pars/${par.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-ivory/40 transition-colors">
                        <span className="font-mono text-[11.5px] text-muted w-24 shrink-0">{par.ref}</span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-medium text-ink">{PAR_TYPE_LABELS[par.type]}</div>
                          <div className="text-[11.5px] text-muted">{par.requesterName} · {formatDate((par.submittedAt || par.createdAt)?.slice(0, 10))}</div>
                        </div>
                        <StatusChip status={par.status} />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {section === 'cadet' && p.kind === 'cadet' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-1 space-y-6">
                  <div className="paper-doc rounded-xl p-6">
                    <div className="eyebrow mb-4">Training status</div>
                    <DefRow label="Program" value="SASP Cadet" />
                    <DefRow label="Started" value={formatDate(cadet?.startedOn)} />
                    <DefRow label="FTO" value={fto ? `${fto.fullName} (#${fto.callsign})` : '—'} />
                    <DefRow label="Progress" value={cadet?.progress != null ? `${cadet.progress}%` : 'Not tracked'} />
                    <DefRow label="Graduation" value={cadet?.graduated ? formatDate(cadet.graduationDate) : 'Pending'} />
                  </div>
                  {canEdit && !cadet?.graduated && (
                    <button
                      className="btn-primary w-full justify-center"
                      onClick={() => {
                        mutate((d) => graduateCadet(d, p.id, 'Officer'),
                          { actor: userProfile?.display_name || 'System', action: 'cadet.graduate', entity: 'personnel', entityId: p.id, summary: `Graduated ${p.fullName} to officer` })
                      }}
                    >
                      <GraduationCap size={15} /> Graduate to officer
                    </button>
                  )}
                  {canEdit && (
                    <button className="btn-ghost w-full justify-center" onClick={() => {
                      mutate((d) => {
                        const f = prompt('Assign FTO (personnel id or callsign):')
                        if (!f) return
                        const target = d.personnel.find((x) => x.callsign === f || x.id === f)
                        if (target) updateCadetRecord(d, p.id, { ftoId: target.id })
                      })
                    }}>Assign FTO</button>
                  )}
                </div>
                <div className="lg:col-span-2">
                  <div className="flex items-center justify-between mb-4">
                    <div className="eyebrow">Training records & evaluations</div>
                    {canEdit && <button className="btn-ghost btn-sm" onClick={() => setTrainOpen(true)}><Plus size={13} /> Log training</button>}
                  </div>
                  {training.length === 0 ? (
                    <EmptyState title="No training records" sub="Log evaluations and qualifications here." />
                  ) : (
                    <div className="space-y-3">
                      {training.map((t) => (
                        <div key={t.id} className="paper-doc rounded-xl p-5">
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <span className="font-semibold text-ink text-[14px]">{t.category}</span>
                            <div className="flex items-center gap-2">
                              {t.result && <StatusChip status={t.result} />}
                              <span className="text-[11px] font-mono text-muted">{formatDate(t.date)}</span>
                            </div>
                          </div>
                          {t.notes && <p className="text-[12.5px] text-muted mt-2">{t.notes}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="text-center text-[10.5px] text-muted mt-4 pb-2">
          SASP Personnel Administration · Confidential record · {ROLE_LABELS[role]}
        </div>
      </div>

      {/* modals */}
      <EditPersonnelDrawer open={editOpen} onClose={() => setEditOpen(false)} p={p} />
      <AddEventModal open={eventOpen} onClose={() => setEventOpen(false)} personnelId={p.id} />
      <AddDisciplineModal open={discOpen} onClose={() => setDiscOpen(false)} personnelId={p.id} issuedBy={userProfile?.display_name || ''} />
      <AddDocumentModal open={docOpen} onClose={() => setDocOpen(false)} personnelId={p.id} />
      <AddTrainingModal open={trainOpen} onClose={() => setTrainOpen(false)} cadetId={p.id} />
    </div>
  )
}
