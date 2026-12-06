import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import gsap from 'gsap'
import { useDatabase } from '../lib/store'
import { useAuth } from '../contexts/AuthContext'
import { PageHeader, SearchInput, EmptyState, Modal, Field, Select } from '../components/ui'
import { createPersonnel } from '../lib/actions'
import { can, Personnel } from '../types'
import { FolderCard, BandRule, badgeCompare } from './PersonnelArchive'
import { Plus } from 'lucide-react'

export default function Cadets() {
  const { db, mutate } = useDatabase()
  const { role, userProfile } = useAuth()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ callsign: '', fullName: '', joinDate: '' })
  const wallRef = useRef<HTMLDivElement>(null)

  const canManage = can(role, 'cadets.manage')

  const { inTraining, graduated } = useMemo(() => {
    if (!db) return { inTraining: [] as Personnel[], graduated: [] as Personnel[] }
    const q = query.toLowerCase()
    const match = (p: Personnel) =>
      !q || `${p.fullName} ${p.callsign} ${p.discord} ${p.position}`.toLowerCase().includes(q)
    const people = db.personnel.filter((p) => p.kind === 'cadet' && match(p))
    const gradIds = new Set(db.cadetRecords.filter((c) => c.graduated).map((c) => c.personnelId))
    const inT = people.filter((p) => !gradIds.has(p.id)).sort(badgeCompare)
    const grad = people.filter((p) => gradIds.has(p.id)).sort(badgeCompare)
    return { inTraining: inT, graduated: grad }
  }, [db, query])

  // GSAP staggered entrance for the folder wall
  useEffect(() => {
    if (!wallRef.current) return
    const items = wallRef.current.querySelectorAll('.folder-card')
    gsap.fromTo(
      items,
      { opacity: 0, y: 18, rotate: (i) => (i % 2 ? 2 : -2) },
      { opacity: 1, y: 0, rotate: 0, duration: 0.5, stagger: 0.018, ease: 'power2.out', overwrite: true }
    )
  }, [inTraining.length, graduated.length, query])

  // cadet callsigns are locked to 601–615; issued numbers can't be re-issued
  const callsignOptions = useMemo(() => {
    const used = new Set((db?.personnel || []).map((p) => p.callsign).filter(Boolean))
    return Array.from({ length: 15 }, (_, i) => {
      const n = String(601 + i)
      const taken = used.has(n)
      return { value: n, label: `#${n}`, hint: taken ? 'Issued' : undefined, disabled: taken }
    })
  }, [db])

  const create = () => {
    if (!form.fullName.trim()) return
    let id = ''
    mutate((d) => { id = createPersonnel(d, { kind: 'cadet', callsign: form.callsign, fullName: form.fullName, rank: 'Cadet', joinDate: form.joinDate || null, status: 'Active' }).id },
      { actor: userProfile?.display_name || 'System', action: 'personnel.create', entity: 'personnel', summary: `Enrolled cadet ${form.fullName}` })
    setModalOpen(false)
    setForm({ callsign: '', fullName: '', joinDate: '' })
    navigate(`/personnel/${id}`)
  }

  if (!db) return null

  const bands = [
    { title: 'In Training', people: inTraining },
    { title: 'Graduated', people: graduated },
  ].filter((b) => b.people.length > 0)

  // progress / FTO shown inside each folder's meta line
  const metaFor = (p: Personnel) => {
    const cr = db.cadetRecords.find((c) => c.personnelId === p.id)
    const parts: string[] = []
    if (cr?.progress != null) parts.push(`${cr.progress}% trained`)
    if (cr?.ftoId) {
      const fto = db.personnel.find((x) => x.id === cr.ftoId)
      if (fto) parts.push(`FTO ${fto.fullName}`)
    }
    return parts.join(' · ')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Cadet Program"
        title="Cadet records"
        sub="Recruit trainees, assigned FTOs, training progress, and graduation · history is preserved when a cadet is commissioned."
        actions={
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="font-serif text-[22px] font-semibold leading-none">{inTraining.length}</div>
              <div className="text-[10px] uppercase tracking-micro text-muted mt-1">in training</div>
            </div>
            <div className="w-px h-8 bg-line" />
            <div className="text-right">
              <div className="font-serif text-[22px] font-semibold leading-none">{graduated.length}</div>
              <div className="text-[10px] uppercase tracking-micro text-muted mt-1">graduated</div>
            </div>
            {canManage && <button className="btn-primary" onClick={() => setModalOpen(true)}><Plus size={15} /> Enroll cadet</button>}
          </div>
        }
      />

      <div className="mb-7"><SearchInput value={query} onChange={setQuery} placeholder="Search cadets…" className="w-80" /></div>

      <div ref={wallRef} className="space-y-10">
        {bands.length === 0 ? (
          <EmptyState title="No cadet files match" sub="Enroll a cadet to begin a training record." />
        ) : (
          bands.map((band) => (
            <Fragment key={band.title}>
              <BandRule label={band.title} />
              <div className="flex flex-wrap items-end gap-x-2 gap-y-9 pl-1 mt-5">
                {band.people.map((p) => (
                  <div key={p.id} className="folder-card"><FolderCard p={p} subs={metaFor(p)} /></div>
                ))}
              </div>
            </Fragment>
          ))
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Enroll new cadet" wide>
        <div className="space-y-4">
          <Field label="Full name *"><input className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Calls / badge">
              <Select options={callsignOptions} value={form.callsign} onChange={(v) => setForm({ ...form, callsign: v })} placeholder="Select callsign…" />
            </Field>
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
