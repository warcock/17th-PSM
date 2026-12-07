import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDatabase } from '../lib/store'
import { useAuth } from '../contexts/AuthContext'
import { PageHeader, StatusChip, Field, Modal, EmptyState, GlideSelect } from '../components/ui'
import { personById, formatDate } from '../lib/seed'
import { createSubdivision, updateSubdivision, addMember, removeMember, appointLeader, removeLeader } from '../lib/actions'
import { can, Subdivision } from '../types'
import { Plus, Crown, Users, Pencil } from 'lucide-react'

function SubdivisionCard({ s, canManage }: { s: Subdivision; canManage: boolean }) {
  const { db, mutate } = useDatabase()
  const { userProfile } = useAuth()
  const [editOpen, setEditOpen] = useState(false)
  const [memberOpen, setMemberOpen] = useState(false)
  const [leaderOpen, setLeaderOpen] = useState(false)
  const [desc, setDesc] = useState(s.description)
  const [minRank, setMinRank] = useState(s.minRank)
  const [selMember, setSelMember] = useState('')
  const [selRole, setSelRole] = useState('Member')
  const [selLeader, setSelLeader] = useState('')
  const [selTitle, setSelTitle] = useState('Commander')

  if (!db) return null

  const audit = (action: string, summary: string) => ({ actor: userProfile?.display_name || 'System', action, entity: 'subdivisions', entityId: s.id, summary })

  const activeMembers = s.members.filter((m) => !m.endedOn)
  const activeLeaders = s.leadership.filter((l) => !l.endedOn)
  const eligible = db.personnel.filter((p) => p.status === 'Active' && p.kind === 'officer' && !activeMembers.some((m) => m.personnelId === p.id))

  return (
    <div className="card overflow-hidden">
      {/* header */}
      <div className="px-5 pt-4 pb-3 border-b border-lineSoft/70 flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-serif text-[17px] font-semibold">{s.name}</h3>
            <StatusChip status={s.status} />
          </div>
          <div className="text-[11.5px] text-muted mt-1">
            {s.minRank && <>Min. rank: {s.minRank} · </>}
            {s.establishedOn && <>Est. {formatDate(s.establishedOn)}</>}
          </div>
        </div>
        {canManage && (
          <div className="flex gap-1.5">
            <button className="btn-ghost btn-sm" onClick={() => setEditOpen(true)} title="Edit"><Pencil size={12} /></button>
          </div>
        )}
      </div>

      {/* leadership */}
      <div className="px-5 py-3 border-b border-lineSoft/60 bg-amberSoft/30">
        <div className="eyebrow mb-2 flex items-center gap-1.5"><Crown size={11} /> Leadership</div>
        {activeLeaders.length === 0 ? (
          <div className="text-[12px] text-muted">No leadership appointed.</div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {activeLeaders.map((l) => {
              const p = personById(db, l.personnelId)
              return (
                <span key={l.title} className="chip bg-surface border border-line text-ink">
                  {l.title}: {p ? `${p.fullName} (#${p.callsign})` : '·'}
                  {canManage && (
                    <button className="ml-1 text-muted hover:text-brick" onClick={() => mutate((d) => removeLeader(d, s.id, l.personnelId, l.title), audit('subdivision.leader.remove', `Removed ${l.title} from ${s.name}`))}>×</button>
                  )}
                </span>
              )
            })}
          </div>
        )}
        {canManage && (
          <button className="text-[11.5px] text-accent font-medium mt-2 hover:underline" onClick={() => setLeaderOpen(!leaderOpen)}>
            {leaderOpen ? 'Close' : '+ Appoint leader'}
          </button>
        )}
        {leaderOpen && canManage && (
          <div className="flex flex-wrap items-end gap-2 mt-2.5">
            <GlideSelect
              className="w-48"
              searchable
              options={[{ value: '', label: 'Select officer…' }, ...db.personnel.filter((p) => p.status === 'Active').map((p) => ({ value: p.id, label: `${p.fullName} (#${p.callsign})` }))]}
              value={selLeader}
              onChange={setSelLeader}
            />
            <GlideSelect
              className="w-40"
              options={['Commander', 'Deputy Commander', 'Chief', 'Deputy Chief', 'Supervisor', 'Lead'].map((t) => ({ value: t, label: t }))}
              value={selTitle}
              onChange={setSelTitle}
            />
            <button className="btn-primary btn-sm" disabled={!selLeader} onClick={() => {
              mutate((d) => appointLeader(d, s.id, selLeader, selTitle), audit('subdivision.leader.appoint', `Appointed leader in ${s.name}`))
              setSelLeader('')
            }}>Appoint</button>
          </div>
        )}
      </div>

      {/* members */}
      <div className="px-5 py-3">
        <div className="flex items-center justify-between mb-2">
          <div className="eyebrow flex items-center gap-1.5"><Users size={11} /> Members ({activeMembers.length})</div>
          {canManage && (
            <button className="text-[11.5px] text-accent font-medium hover:underline" onClick={() => setMemberOpen(!memberOpen)}>
              {memberOpen ? 'Close' : '+ Add member'}
            </button>
          )}
        </div>
        {memberOpen && canManage && (
          <div className="flex flex-wrap items-end gap-2 mb-3 rounded-lg bg-ivory/50 border border-lineSoft p-3">
            <GlideSelect
              className="w-52"
              searchable
              options={[{ value: '', label: 'Select officer…' }, ...eligible.map((p) => ({ value: p.id, label: `${p.fullName} (#${p.callsign})` }))]}
              value={selMember}
              onChange={setSelMember}
            />
            <input className="input w-32" value={selRole} onChange={(e) => setSelRole(e.target.value)} placeholder="Role" />
            <button className="btn-primary btn-sm" disabled={!selMember} onClick={() => {
              mutate((d) => addMember(d, s.id, selMember, selRole), audit('subdivision.member.add', `Added member to ${s.name}`))
              setSelMember('')
            }}>Add</button>
          </div>
        )}
        {activeMembers.length === 0 ? (
          <div className="text-[12px] text-muted">No active members.</div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {activeMembers.map((m) => {
              const p = personById(db, m.personnelId)
              return (
                <span key={m.personnelId} className="chip bg-ivory border border-line text-inkSoft">
                  {p ? <Link to={`/personnel/${p.id}`} className="hover:underline">{p.fullName}</Link> : '·'}
                  <span className="text-muted">· {m.role}</span>
                  {canManage && (
                    <button className="ml-1 text-muted hover:text-brick" title="End membership" onClick={() => mutate((d) => removeMember(d, s.id, m.personnelId), audit('subdivision.member.remove', `Removed member from ${s.name}`))}>×</button>
                  )}
                </span>
              )
            })}
          </div>
        )}
        {s.notes && <div className="text-[11.5px] text-muted mt-3">{s.notes}</div>}
      </div>

      {/* edit modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={`Edit ${s.name}`}>
        <div className="space-y-4">
          <Field label="Description"><textarea className="input min-h-[70px]" value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Minimum rank"><input className="input" value={minRank} onChange={(e) => setMinRank(e.target.value)} placeholder="e.g. Officer" /></Field>
            <Field label="Status">
              <GlideSelect
                options={['Active', 'Inactive', 'Forming'].map((x) => ({ value: x, label: x }))}
                value={s.status}
                onChange={(v) => mutate((d) => updateSubdivision(d, s.id, { status: v as any }), audit('subdivision.update', `Updated ${s.name}`))}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setEditOpen(false)}>Close</button>
            <button className="btn-primary" onClick={() => { mutate((d) => updateSubdivision(d, s.id, { description: desc, minRank }), audit('subdivision.update', `Updated ${s.name}`)); setEditOpen(false) }}>Save</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default function Subdivisions() {
  const { db, mutate } = useDatabase()
  const { role, userProfile } = useAuth()
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')

  const canManage = can(role, 'subdivisions.manage')

  const sorted = useMemo(() => {
    if (!db) return []
    return [...db.subdivisions].sort((a, b) => {
      const ma = a.members.filter((m) => !m.endedOn).length
      const mb = b.members.filter((m) => !m.endedOn).length
      return mb - ma || a.name.localeCompare(b.name)
    })
  }, [db])

  if (!db) return null

  return (
    <div>
      <PageHeader
        eyebrow="Organization"
        title="Subdivisions"
        sub="Operational units with membership and leadership tracked as independent records."
        actions={canManage ? <button className="btn-primary" onClick={() => setCreateOpen(true)}><Plus size={15} /> New subdivision</button> : undefined}
      />

      {sorted.length === 0 ? (
        <EmptyState title="No subdivisions" sub="Create a subdivision to begin organizing personnel." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {sorted.map((s) => <SubdivisionCard key={s.id} s={s} canManage={canManage} />)}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New subdivision">
        <div className="space-y-4">
          <Field label="Name *"><input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. K9 Unit" /></Field>
          <Field label="Description"><textarea className="input min-h-[70px]" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} /></Field>
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button className="btn-primary" disabled={!newName.trim()} onClick={() => {
              mutate((d) => createSubdivision(d, newName.trim(), newDesc),
                { actor: userProfile?.display_name || 'System', action: 'subdivision.create', entity: 'subdivisions', summary: `Created subdivision ${newName}` })
              setCreateOpen(false); setNewName(''); setNewDesc('')
            }}>Create</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
