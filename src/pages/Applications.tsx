import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useModuleTable } from '../lib/moduleDb'
import { usePermissions } from '../lib/permissions'
import { useAuth } from '../contexts/AuthContext'
import { ApplicationRow, APPLICATION_STATUS_LABELS, ApplicationStatus } from '../types/recruitment'
import { PageHeader, Modal, Field, SearchInput, EmptyState, StatusChip } from '../components/ui'
import RubberSegment from '../components/RubberSegment'
import { RS_FILTER_THEME } from './Pars'
import { formatDate } from '../lib/seed'
import { Plus, ClipboardList, ChevronRight } from 'lucide-react'

const STATUSES: ApplicationStatus[] = ['submitted', 'under_review', 'awaiting_interview', 'interview_scheduled', 'interview_completed', 'accepted', 'denied', 'withdrawn']

export default function Applications() {
  const apps = useModuleTable<ApplicationRow>('applications')
  const { can } = usePermissions()
  const { user, userProfile } = useAuth()
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [newOpen, setNewOpen] = useState(false)

  const canCreate = can('applications.manage') || can('applications.review')

  const rows = useMemo(() => {
    let list = apps.rows
    if (statusFilter !== 'all') list = list.filter((a) => a.status === statusFilter)
    if (q.trim()) {
      const s = q.toLowerCase()
      list = list.filter((a) =>
        a.applicant_name.toLowerCase().includes(s) ||
        a.discord_username.toLowerCase().includes(s) ||
        a.discord_id.includes(s) ||
        a.region.toLowerCase().includes(s))
    }
    return [...list].sort((a, b) => b.applied_at.localeCompare(a.applied_at))
  }, [apps.rows, q, statusFilter])

  return (
    <div>
      <PageHeader
        eyebrow="Recruitment"
        title="Applications"
        sub="Applicant dossiers for SASP recruitment · review, interview, and conversion pipeline."
        actions={canCreate ? <button className="btn-primary" onClick={() => setNewOpen(true)}><Plus size={14} /> New application</button> : undefined}
      />

      <div className="sticky top-12 z-20 -mx-4 px-4 py-3 mb-5 bg-paper border-b border-lineSoft flex flex-wrap items-center gap-3 sm:-mx-6 sm:px-6">
        <SearchInput value={q} onChange={setQ} placeholder="Search name, Discord, region…" className="w-full sm:w-72" />
        <div className="overflow-x-auto max-w-full">
          <RubberSegment
            items={[
              { value: 'all', label: 'All' },
              ...STATUSES.map((s) => ({ value: s, label: APPLICATION_STATUS_LABELS[s] })),
            ]}
            value={statusFilter}
            onChange={setStatusFilter}
            equalSlots={false}
            aria-label="Filter applications by status"
            {...RS_FILTER_THEME}
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={apps.rows.length === 0 ? 'No applications yet' : 'No matching applications'}
          sub={apps.rows.length === 0 ? 'Applicant dossiers will appear here as applications are submitted.' : 'Try a different search or filter.'}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {rows.map((a) => (
            <Link
              key={a.id}
              to={`/applications/${a.id}`}
              className="card p-5 group hover:border-accent/40 hover:shadow-md transition-all flex flex-col"
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="w-10 h-12 rounded-md bg-ivory border border-lineSoft flex items-center justify-center shrink-0">
                  <ClipboardList size={16} className="text-accent" />
                </div>
                <StatusChip status={APPLICATION_STATUS_LABELS[a.status]} />
              </div>
              <div className="font-serif text-[17px] font-semibold text-ink leading-tight">{a.applicant_name}</div>
              <div className="text-[12px] text-muted mt-1">
                {a.discord_username ? `@${a.discord_username}` : a.discord_id || 'No Discord'}
                {a.region ? ` · ${a.region}` : ''}
              </div>
              <div className="flex items-center justify-between mt-4 pt-3 border-t border-lineSoft/70">
                <span className="text-[11px] text-muted">Applied {formatDate(a.applied_at?.slice(0, 10))}</span>
                <ChevronRight size={14} className="text-muted group-hover:text-accent transition-colors" />
              </div>
            </Link>
          ))}
        </div>
      )}

      <NewApplicationModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        actor={userProfile?.display_name || 'Staff'}
        userId={user?.id ?? null}
        onSave={async (row) => { await apps.insert(row); setNewOpen(false) }}
      />
    </div>
  )
}

function NewApplicationModal({ open, onClose, actor, userId, onSave }: {
  open: boolean; onClose: () => void; actor: string; userId: string | null
  onSave: (row: Omit<ApplicationRow, 'id'>) => Promise<void>
}) {
  const [f, setF] = useState({
    applicant_name: '', discord_username: '', discord_id: '', age: '',
    region: '', timezone: '', why: '', experience: '', availability: '',
  })
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }))

  const submit = async () => {
    if (!f.applicant_name.trim()) return
    const now = new Date().toISOString()
    await onSave({
      applicant_name: f.applicant_name.trim(),
      discord_username: f.discord_username.trim(),
      discord_id: f.discord_id.trim(),
      applied_at: now,
      age: f.age ? parseInt(f.age, 10) : null,
      region: f.region.trim(),
      timezone: f.timezone.trim(),
      status: 'submitted',
      responses: {
        'Why do you want to join SASP?': f.why,
        'Relevant experience': f.experience,
        'Availability': f.availability,
      },
      assigned_interviewer: '',
      final_decision: '',
      decided_by: '',
      decided_at: null,
      cadet_id: null,
      created_by: userId,
      created_at: now,
      updated_at: now,
    })
    setF({ applicant_name: '', discord_username: '', discord_id: '', age: '', region: '', timezone: '', why: '', experience: '', availability: '' })
    void actor
  }

  return (
    <Modal open={open} onClose={onClose} title="New application" wide>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Full name *"><input className="input" value={f.applicant_name} onChange={(e) => set('applicant_name', e.target.value)} /></Field>
          <Field label="Discord username"><input className="input" value={f.discord_username} onChange={(e) => set('discord_username', e.target.value)} placeholder="without @" /></Field>
          <Field label="Discord user ID"><input className="input font-mono text-[12px]" value={f.discord_id} onChange={(e) => set('discord_id', e.target.value)} /></Field>
          <Field label="Age"><input type="number" className="input" value={f.age} onChange={(e) => set('age', e.target.value)} /></Field>
          <Field label="Region"><input className="input" value={f.region} onChange={(e) => set('region', e.target.value)} placeholder="e.g. Liberty County" /></Field>
          <Field label="Timezone (IANA)"><input className="input" value={f.timezone} onChange={(e) => set('timezone', e.target.value)} placeholder="e.g. America/New_York" /></Field>
        </div>
        <Field label="Why do you want to join SASP?"><textarea className="input min-h-[70px]" value={f.why} onChange={(e) => set('why', e.target.value)} /></Field>
        <Field label="Relevant experience"><textarea className="input min-h-[60px]" value={f.experience} onChange={(e) => set('experience', e.target.value)} /></Field>
        <Field label="Availability"><input className="input" value={f.availability} onChange={(e) => set('availability', e.target.value)} placeholder="e.g. Weekday evenings, weekends" /></Field>
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={submit} disabled={!f.applicant_name.trim()}>Record application</button>
        </div>
      </div>
    </Modal>
  )
}
