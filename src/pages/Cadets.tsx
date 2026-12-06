import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDatabase } from '../lib/store'
import { useAuth } from '../contexts/AuthContext'
import { PageHeader, StatusChip, SearchInput, EmptyState, Modal, Field } from '../components/ui'
import { formatDate, personById } from '../lib/seed'
import { createPersonnel } from '../lib/actions'
import { can } from '../types'
import { GraduationCap, Plus } from 'lucide-react'

export default function Cadets() {
  const { db, mutate } = useDatabase()
  const { role, userProfile } = useAuth()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ callsign: '', fullName: '', joinDate: '' })

  const canManage = can(role, 'cadets.manage')

  const cadets = useMemo(() => {
    if (!db) return []
    const q = query.toLowerCase()
    return db.personnel
      .filter((p) => p.kind === 'cadet')
      .filter((p) => !q || `${p.fullName} ${p.callsign} ${p.discord}`.toLowerCase().includes(q))
      .map((p) => {
        const cr = db.cadetRecords.find((c) => c.personnelId === p.id)
        const fto = cr?.ftoId ? personById(db, cr.ftoId) : null
        const trainings = db.trainingRecords.filter((t) => t.cadetId === p.id)
        return { p, cr, fto, trainings: trainings.length }
      })
      .sort((a, b) => {
        const ga = a.cr?.graduated ? 1 : 0, gb = b.cr?.graduated ? 1 : 0
        return ga - gb || a.p.fullName.localeCompare(b.p.fullName)
      })
  }, [db, query])

  const inTraining = cadets.filter((c) => !c.cr?.graduated).length
  const graduated = cadets.filter((c) => c.cr?.graduated).length

  const create = () => {
    if (!form.fullName.trim()) return
    let id = ''
    mutate((d) => { id = createPersonnel(d, { kind: 'cadet', callsign: form.callsign, fullName: form.fullName, rank: 'Cadet', joinDate: form.joinDate || null, status: 'Cadet' }).id },
      { actor: userProfile?.display_name || 'System', action: 'personnel.create', entity: 'personnel', summary: `Enrolled cadet ${form.fullName}` })
    setModalOpen(false)
    setForm({ callsign: '', fullName: '', joinDate: '' })
    navigate(`/personnel/${id}`)
  }

  if (!db) return null

  return (
    <div>
      <PageHeader
        eyebrow="Cadet Program"
        title="Cadet records"
        sub="Recruit trainees, assigned FTOs, training progress, and graduation — history is preserved when a cadet is commissioned."
        actions={
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="font-serif text-[22px] font-semibold leading-none">{inTraining}</div>
              <div className="text-[10px] uppercase tracking-micro text-muted mt-1">in training</div>
            </div>
            <div className="w-px h-8 bg-line" />
            <div className="text-right">
              <div className="font-serif text-[22px] font-semibold leading-none">{graduated}</div>
              <div className="text-[10px] uppercase tracking-micro text-muted mt-1">graduated</div>
            </div>
            {canManage && <button className="btn-primary" onClick={() => setModalOpen(true)}><Plus size={15} /> Enroll cadet</button>}
          </div>
        }
      />

      <div className="mb-5"><SearchInput value={query} onChange={setQuery} placeholder="Search cadets…" className="w-80" /></div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-ivory/50">
                <th className="th">Cadet</th>
                <th className="th">Calls / badge</th>
                <th className="th">Started</th>
                <th className="th">FTO</th>
                <th className="th">Training</th>
                <th className="th">Progress</th>
                <th className="th">Status</th>
                <th className="th text-right">File</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-lineSoft/70">
              {cadets.map(({ p, cr, fto, trainings }) => (
                <tr key={p.id} className="hover:bg-ivory/40 transition-colors cursor-pointer" onClick={() => navigate(`/personnel/${p.id}`)}>
                  <td className="td">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-accentSoft border border-accent/20 flex items-center justify-center">
                        <GraduationCap size={14} className="text-accent" />
                      </div>
                      <span className="font-medium text-ink">{p.fullName}</span>
                    </div>
                  </td>
                  <td className="td font-mono text-[12px]">#{p.callsign || '—'}</td>
                  <td className="td text-[12.5px]">{formatDate(cr?.startedOn || p.joinDate)}</td>
                  <td className="td text-[12.5px]">{fto ? `${fto.fullName}` : <span className="text-muted">Unassigned</span>}</td>
                  <td className="td text-[12.5px]">{trainings} record{trainings === 1 ? '' : 's'}</td>
                  <td className="td">
                    {cr?.progress != null ? (
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 rounded-full bg-sand overflow-hidden">
                          <div className="h-full bg-accent rounded-full" style={{ width: `${cr.progress}%` }} />
                        </div>
                        <span className="text-[11px] text-muted">{cr.progress}%</span>
                      </div>
                    ) : <span className="text-muted text-[12px]">—</span>}
                  </td>
                  <td className="td"><StatusChip status={cr?.graduated ? 'Graduated' : p.status} dot /></td>
                  <td className="td text-right"><span className="link text-[12.5px]">Open →</span></td>
                </tr>
              ))}
              {cadets.length === 0 && (
                <tr><td colSpan={8}><EmptyState title="No cadets found" sub="Enroll a cadet to begin a training record." /></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Enroll new cadet">
        <div className="space-y-4">
          <Field label="Full name *"><input className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Calls / badge"><input className="input" value={form.callsign} onChange={(e) => setForm({ ...form, callsign: e.target.value })} /></Field>
            <Field label="Start date"><input type="date" className="input" value={form.joinDate} onChange={(e) => setForm({ ...form, joinDate: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setModalOpen(false)}>Cancel</button>
            <button className="btn-primary" onClick={create} disabled={!form.fullName.trim()}>Enroll</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
