import { useMemo, useState } from 'react'
import { useModuleTable } from '../lib/moduleDb'
import { usePermissions } from '../lib/permissions'
import { useAuth } from '../contexts/AuthContext'
import { useDatabase } from '../lib/store'
import { FtoReportRow, FtoChecklistItemRow, FtoCadetChecklistRow, FTO_AREAS } from '../types/fto'
import { PageHeader, Modal, Field, EmptyState } from '../components/ui'
import { formatDate } from '../lib/seed'
import { ClipboardCheck, Plus, Pencil, FileText, CheckCircle2 } from 'lucide-react'

export default function FtoReports() {
  const reports = useModuleTable<FtoReportRow>('fto_reports')
  const checkItems = useModuleTable<FtoChecklistItemRow>('fto_checklist_items')
  const cadetChecklists = useModuleTable<FtoCadetChecklistRow>('fto_cadet_checklists')
  const { db } = useDatabase()
  const { can } = usePermissions()
  const { userProfile, personnelId } = useAuth()
  const [selectedCadet, setSelectedCadet] = useState<string>('')
  const [editing, setEditing] = useState<FtoReportRow | 'new' | null>(null)
  // checklist toggles made inside the report modal before a new report exists
  const [pendingToggles, setPendingToggles] = useState<Record<string, boolean>>({})

  const canManage = can('fto.reports.manage')

  const cadets = useMemo(
    () => db?.personnel.filter((p) => p.kind === 'cadet') ?? [],
    [db]
  )
  const cadetReports = reports.rows
    .filter((r) => r.cadet_id === selectedCadet)
    .sort((a, b) => b.report_date.localeCompare(a.report_date))

  const personName = (pid: string | null) => pid ? db?.personnel.find((x) => x.id === pid)?.fullName || pid : '·'
  // checklist items checked off under each report's ride-along session
  const itemsFor = (rid: string) =>
    checkItems.rows.filter((i) => i.report_id === rid).sort((a, b) => a.sort - b.sort)

  // the cadet's checklist task items · the report's evaluation list mirrors these
  const cadetTaskItems = useMemo(() => {
    const cl = cadetChecklists.rows.find((c) => c.cadet_id === selectedCadet)
    if (!cl) return [] as FtoChecklistItemRow[]
    return checkItems.rows
      .filter((i) => i.checklist_id === cl.id && !/^final ride/i.test(i.label.trim()))
      .sort((a, b) => a.sort - b.sort)
  }, [cadetChecklists.rows, checkItems.rows, selectedCadet])

  // report checkbox ⇄ checklist item: checking here completes the item on the
  // checklist under this report's session, and vice versa.
  const modalItemChecked = (i: FtoChecklistItemRow) =>
    editing && editing !== 'new' ? (i.report_id === editing.id && i.completed) : !!pendingToggles[i.id]
  const modalItemToggle = async (i: FtoChecklistItemRow) => {
    const cur = modalItemChecked(i)
    if (editing && editing !== 'new') {
      await checkItems.update(i.id, {
        completed: !cur,
        completed_on: !cur ? new Date().toISOString().slice(0, 10) : null,
        completed_by: !cur ? (personnelId || '') : '',
        report_id: !cur ? editing.id : null,
      } as any)
    } else {
      setPendingToggles((p) => ({ ...p, [i.id]: !cur }))
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Training"
        title="FTO Reports"
        sub="Field training officer reports for each cadet · observations, evaluations, and recommendations. Access is restricted to the FTO subdivision and authorized roles."
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* cadet selector */}
        <div className="lg:col-span-1">
          <div className="eyebrow mb-3">Cadets</div>
          <div className="card divide-y divide-lineSoft/60 max-h-[560px] overflow-y-auto">
            {cadets.length === 0 && <div className="px-4 py-6 text-[13px] text-muted text-center">No cadets on record.</div>}
            {cadets.map((c) => {
              const count = reports.rows.filter((r) => r.cadet_id === c.id).length
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedCadet(c.id)}
                  className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors ${selectedCadet === c.id ? 'bg-accentSoft/60' : 'hover:bg-ivory/50'}`}
                >
                  <div className="w-8 h-8 rounded-full bg-navyDeep text-paper text-[11px] font-bold flex items-center justify-center shrink-0">
                    {c.fullName.split(' ').map((n) => n[0]).slice(0, 2).join('')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-ink truncate">{c.fullName}</div>
                    <div className="text-[11px] text-muted">{count} report{count === 1 ? '' : 's'}</div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* report history */}
        <div className="lg:col-span-3">
          {!selectedCadet ? (
            <EmptyState title="Select a cadet" sub="Choose a cadet from the list to view their FTO report history." />
          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <div className="eyebrow">Report history · {db?.personnel.find((x) => x.id === selectedCadet)?.fullName}</div>
                {canManage && (
                  <button className="btn-primary btn-sm" onClick={() => setEditing('new')}>
                    <Plus size={13} /> New report
                  </button>
                )}
              </div>
              {cadetReports.length === 0 ? (
                <EmptyState title="No reports yet" sub="FTO reports for this cadet will appear here." />
              ) : (
                <div className="space-y-3">
                  {cadetReports.map((r) => (
                    <div key={r.id} className="paper-doc rounded-xl p-5">
                      <div className="flex items-start justify-between gap-4 flex-wrap">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-ink text-[14.5px]">{r.session_label || 'Training report'}</span>
                            <span className="chip bg-accentSoft text-accent"><ClipboardCheck size={10} className="mr-1 inline" />FTO</span>
                          </div>
                          <div className="text-[12px] text-muted mt-1">
                            {formatDate(r.report_date)} · FTO: {personName(r.fto_id)}
                          </div>
                        </div>
                        {canManage && (
                          <button className="btn-ghost btn-sm" onClick={() => setEditing(r)}><Pencil size={12} /> Edit</button>
                        )}
                      </div>
                      {r.areas_evaluated?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {r.areas_evaluated.map((a) => <span key={a} className="chip bg-ivory border border-line text-inkSoft text-[10.5px]">{a}</span>)}
                        </div>
                      )}
                      {itemsFor(r.id).length > 0 && (
                        <div className="mt-3">
                          <div className="text-[10px] uppercase tracking-micro text-muted mb-1.5">
                            Checklist items covered · {itemsFor(r.id).length}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {itemsFor(r.id).map((i) => (
                              <span key={i.id} className="chip bg-sageSoft/70 text-sage border border-sage/20 text-[10.5px]">
                                <CheckCircle2 size={9} className="mr-1 inline" />{i.label.replace(/^final ride-along\s*·\s*/i, '')}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {r.observations && <p className="text-[13px] text-inkSoft mt-3 leading-relaxed whitespace-pre-wrap"><span className="text-muted font-medium">Observations: </span>{r.observations}</p>}
                      {r.strengths && <p className="text-[13px] text-inkSoft mt-2 leading-relaxed whitespace-pre-wrap"><span className="text-sage font-medium">Strengths: </span>{r.strengths}</p>}
                      {r.improvements && <p className="text-[13px] text-inkSoft mt-2 leading-relaxed whitespace-pre-wrap"><span className="text-amber font-medium">Needs improvement: </span>{r.improvements}</p>}
                      {r.recommendations && <p className="text-[13px] text-inkSoft mt-2 leading-relaxed whitespace-pre-wrap"><span className="text-accent font-medium">Recommendations: </span>{r.recommendations}</p>}
                      {r.document_name && <div className="text-[11.5px] text-muted mt-2 flex items-center gap-1"><FileText size={11} /> {r.document_name}</div>}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <ReportModal
        open={editing !== null}
        initial={editing === 'new' ? null : editing}
        defaultFto={personnelId}
        actor={userProfile?.display_name || 'FTO'}
        linkedItems={editing && editing !== 'new' ? itemsFor(editing.id) : []}
        taskItems={cadetTaskItems}
        itemChecked={modalItemChecked}
        onItemToggle={modalItemToggle}
        onClose={() => { setEditing(null); setPendingToggles({}) }}
        onSave={async (row) => {
          if (editing && editing !== 'new') {
            await reports.update(editing.id, row)
          } else {
            const created = await reports.insert({ ...row, cadet_id: selectedCadet, created_by: null } as any)
            // apply checklist toggles queued in the modal, linked to the new report
            const today = new Date().toISOString().slice(0, 10)
            for (const [iid, on] of Object.entries(pendingToggles)) {
              if (on) await checkItems.update(iid, { completed: true, completed_on: today, completed_by: personnelId || '', report_id: created.id } as any)
            }
          }
          setPendingToggles({})
          setEditing(null)
        }}
      />
    </div>
  )
}

export function ReportModal({ open, initial, defaultFto, actor, linkedItems, taskItems, itemChecked, onItemToggle, onClose, onSave }: {
  open: boolean
  initial: FtoReportRow | null
  defaultFto: string | null
  actor: string
  linkedItems?: FtoChecklistItemRow[]
  taskItems?: FtoChecklistItemRow[]
  itemChecked?: (item: FtoChecklistItemRow) => boolean
  onItemToggle?: (item: FtoChecklistItemRow) => void
  onClose: () => void
  onSave: (row: Partial<FtoReportRow>) => Promise<void>
}) {
  const [f, setF] = useState({
    report_date: new Date().toISOString().slice(0, 10), session_label: '',
    areas_evaluated: [] as string[], observations: '', strengths: '',
    improvements: '', recommendations: '', notes: '', document_name: '', fto_id: '',
  })
  const [loaded, setLoaded] = useState(false)
  if (open && !loaded) {
    setLoaded(true)
    if (initial) {
      setF({
        report_date: initial.report_date, session_label: initial.session_label,
        areas_evaluated: initial.areas_evaluated || [], observations: initial.observations,
        strengths: initial.strengths, improvements: initial.improvements,
        recommendations: initial.recommendations, notes: initial.notes,
        document_name: initial.document_name, fto_id: initial.fto_id || '',
      })
    } else {
      setF({ report_date: new Date().toISOString().slice(0, 10), session_label: '', areas_evaluated: [], observations: '', strengths: '', improvements: '', recommendations: '', notes: '', document_name: '', fto_id: defaultFto || '' })
    }
  }
  if (!open && loaded) setLoaded(false)

  const toggleArea = (a: string) =>
    setF((x) => ({ ...x, areas_evaluated: x.areas_evaluated.includes(a) ? x.areas_evaluated.filter((v) => v !== a) : [...x.areas_evaluated, a] }))

  const submit = () => onSave({
    report_date: f.report_date, session_label: f.session_label,
    areas_evaluated: f.areas_evaluated, observations: f.observations,
    strengths: f.strengths, improvements: f.improvements,
    recommendations: f.recommendations, notes: f.notes,
    document_name: f.document_name, fto_id: f.fto_id || null,
    updated_at: new Date().toISOString(),
  })

  return (
    <Modal open={open} onClose={onClose} title={initial ? 'Edit FTO report' : 'New FTO report'} wide>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Report date"><input type="date" className="input" value={f.report_date} onChange={(e) => setF({ ...f, report_date: e.target.value })} /></Field>
          <Field label="Training session"><input className="input" value={f.session_label} onChange={(e) => setF({ ...f, session_label: e.target.value })} placeholder="e.g. Session 4 · Traffic stop" /></Field>
          <Field label="FTO">
            <div className="input bg-ivory/50 text-inkSoft">{actor} (you)</div>
          </Field>
          <Field label="Supporting document"><input className="input" value={f.document_name} onChange={(e) => setF({ ...f, document_name: e.target.value })} placeholder="Document name or reference" /></Field>
        </div>
        {taskItems && taskItems.length > 0 ? (
          <Field label="Areas evaluated · checklist items covered this session">
            <div className="rounded-lg border border-lineSoft bg-ivory/40 p-2 max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-x-2">
              {taskItems.map((i) => {
                const checked = itemChecked ? itemChecked(i) : i.completed
                return (
                  <label key={i.id} className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-ivory/70 cursor-pointer text-[12.5px] text-inkSoft">
                    <input
                      type="checkbox"
                      className="accent-accent"
                      checked={checked}
                      disabled={!onItemToggle}
                      onChange={() => onItemToggle?.(i)}
                    />
                    <span className={checked ? 'line-through text-muted' : ''}>{i.label}</span>
                  </label>
                )
              })}
            </div>
          </Field>
        ) : (
          <Field label="Areas evaluated">
            <div className="flex flex-wrap gap-1.5">
              {FTO_AREAS.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggleArea(a)}
                  className={`chip cursor-pointer ${f.areas_evaluated.includes(a) ? 'bg-accentSoft text-accent border border-accent/30' : 'bg-ivory text-inkSoft border border-line'}`}
                >
                  {a}
                </button>
              ))}
            </div>
          </Field>
        )}
        {linkedItems && linkedItems.length > 0 && (
          <Field label={`Checklist items covered by this session · ${linkedItems.length}`}>
            <div className="rounded-lg border border-lineSoft bg-ivory/40 px-3 py-2.5 flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {linkedItems.map((i) => (
                <span key={i.id} className="chip bg-sageSoft/70 text-sage border border-sage/20 text-[10.5px]">
                  <CheckCircle2 size={9} className="mr-1 inline" />{i.label.replace(/^final ride-along\s*·\s*/i, '')}
                </span>
              ))}
            </div>
          </Field>
        )}
        <Field label="Performance observations"><textarea className="input min-h-[80px]" value={f.observations} onChange={(e) => setF({ ...f, observations: e.target.value })} /></Field>
        <Field label="Strengths"><textarea className="input min-h-[60px]" value={f.strengths} onChange={(e) => setF({ ...f, strengths: e.target.value })} /></Field>
        <Field label="Areas requiring improvement"><textarea className="input min-h-[60px]" value={f.improvements} onChange={(e) => setF({ ...f, improvements: e.target.value })} /></Field>
        <Field label="Recommendations"><textarea className="input min-h-[60px]" value={f.recommendations} onChange={(e) => setF({ ...f, recommendations: e.target.value })} /></Field>
        <Field label="Additional notes"><textarea className="input min-h-[60px]" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={submit}>Save report</button>
        </div>
        <div className="text-[10.5px] text-muted text-right">Recorded as {actor}</div>
      </div>
    </Modal>
  )
}
