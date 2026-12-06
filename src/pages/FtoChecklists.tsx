import { useMemo, useState } from 'react'
import { useModuleTable } from '../lib/moduleDb'
import { usePermissions } from '../lib/permissions'
import { useAuth } from '../contexts/AuthContext'
import { useDatabase } from '../lib/store'
import {
  FtoChecklistTemplateRow, FtoChecklistTemplateItemRow, FtoCadetChecklistRow, FtoChecklistItemRow, FtoReportRow,
} from '../types/fto'
import { ReportModal } from './FtoReports'
import { PageHeader, Modal, Field, EmptyState } from '../components/ui'
import { formatDate } from '../lib/seed'
import { Plus, Trash2, Pencil, CheckCircle2, Circle, Lock } from 'lucide-react'

export default function FtoChecklists() {
  const templates = useModuleTable<FtoChecklistTemplateRow>('fto_checklist_templates')
  const templateItems = useModuleTable<FtoChecklistTemplateItemRow>('fto_checklist_template_items')
  const checklists = useModuleTable<FtoCadetChecklistRow>('fto_cadet_checklists')
  const items = useModuleTable<FtoChecklistItemRow>('fto_checklist_items')
  const reports = useModuleTable<FtoReportRow>('fto_reports')
  const { db } = useDatabase()
  const { can } = usePermissions()
  const { personnelId, role, userProfile } = useAuth()

  const canView = can('fto.checklists.view')
  const canManage = can('fto.checklists.manage')
  const canAdminTemplates = can('settings.manage')

  const [selectedCadet, setSelectedCadet] = useState<string>('')
  const [editingTemplate, setEditingTemplate] = useState<FtoChecklistTemplateRow | 'new' | null>(null)
  const [warnOpen, setWarnOpen] = useState(false)
  const [needReportOpen, setNeedReportOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [sessionReportId, setSessionReportId] = useState<string>('')
  // checklist toggles made inside the new-report modal before the report exists
  const [reportPending, setReportPending] = useState<Record<string, boolean>>({})

  const cadets = useMemo(
    () => db?.personnel.filter((p) => p.kind === 'cadet') ?? [],
    [db]
  )
  const cadetChecklist = checklists.rows.find((c) => c.cadet_id === selectedCadet) ?? null
  const checklistItems = items.rows
    .filter((i) => i.checklist_id === cadetChecklist?.id)
    .sort((a, b) => a.sort - b.sort)

  const personName = (pid: string | null) => pid ? db?.personnel.find((x) => x.id === pid)?.fullName || pid : '·'

  // FTO reports for this cadet · every check-off session must file one
  const cadetReports = useMemo(
    () => reports.rows.filter((r) => r.cadet_id === selectedCadet).sort((a, b) => b.report_date.localeCompare(a.report_date)),
    [reports.rows, selectedCadet]
  )
  const reportLabel = (rid: string | null | undefined) => {
    const r = reports.rows.find((x) => x.id === rid)
    return r ? `${r.session_label || 'Report'} · ${formatDate(r.report_date)}` : null
  }

  // split checklist into training tasks vs final ride-along eval entries
  const isEvalItem = (i: FtoChecklistItemRow) => /^final ride/i.test(i.label.trim())
  const taskItems = checklistItems.filter((i) => !isEvalItem(i))
  const evalItems = checklistItems.filter(isEvalItem)
  const done = taskItems.filter((i) => i.completed).length
  const pct = taskItems.length ? Math.round((done / taskItems.length) * 100) : 0
  const allTasksDone = taskItems.length > 0 && taskItems.every((i) => i.completed)

  // group tasks into labeled sections, preserving template order
  const taskGroups = useMemo(() => {
    const defs: [RegExp, string][] = [
      [/^mdt/i, 'MDT Usage'],
      [/shadow ride/i, 'Shadow Ride Alongs'],
      [/incident report/i, 'Incident Reports'],
      [/^use of force/i, 'Use of Force'],
      [/^10-80|^pit/i, '10-80 & PIT'],
      [/^10-70/i, '10-70 Foot Pursuits'],
      [/^10-11/i, '10-11 Traffic Stops'],
      [/robbery|heist|hostage/i, 'Robbery / Heist / Hostage'],
      [/lawyer|bail|warrant/i, 'Legal Procedures'],
      [/8 hours|4 days/i, 'Duty Requirements'],
      [/radio/i, 'Radio Discipline'],
      [/miranda/i, 'Miranda Rights'],
      [/personality|professionalism/i, 'Professionalism'],
    ]
    const map = new Map<string, { label: string; items: FtoChecklistItemRow[] }>()
    for (const item of taskItems) {
      const def = defs.find(([re]) => re.test(item.label))
      const key = def ? def[1] : 'Other'
      const g = map.get(key) || { label: key, items: [] as FtoChecklistItemRow[] }
      g.items.push(item)
      map.set(key, g)
    }
    return [...map.values()]
  }, [checklistItems])

  // ride-along scoring: 4 categories /10, 70% (28/40) to pass
  const evalTotal = evalItems.reduce((s, i) => s + (typeof i.score === 'number' ? i.score : 0), 0)
  const evalScored = evalItems.filter((i) => typeof i.score === 'number').length
  const evalPass = evalItems.length > 0 && evalScored === evalItems.length ? evalTotal >= 28 : null

  // FTOs (non-Lead-Command) can't complete more than 50% of the tasks alone
  const isLeadCommand = role === 'command' || role === 'admin'
  const tryToggle = async (item: FtoChecklistItemRow) => {
    if (!item.completed && canManage) {
      // every ride-along session must have a report on file
      if (!sessionReportId) {
        setNeedReportOpen(true)
        return
      }
      if (!isLeadCommand && done + 1 > Math.floor(taskItems.length / 2)) {
        setWarnOpen(true)
        return
      }
    }
    const completed = !item.completed
    await items.update(item.id, {
      completed,
      completed_on: completed ? new Date().toISOString().slice(0, 10) : null,
      completed_by: completed ? (personnelId || '') : '',
      report_id: completed ? sessionReportId || null : null,
    } as any)
  }

  const saveEvalScore = async (item: FtoChecklistItemRow, score: number | null) => {
    await items.update(item.id, {
      score,
      completed: score != null,
      completed_on: score != null ? new Date().toISOString().slice(0, 10) : null,
      completed_by: score != null ? (personnelId || '') : '',
      report_id: score != null ? sessionReportId || item.report_id || null : item.report_id ?? null,
    } as any)
  }

  const createChecklistFromTemplate = async (templateId: string) => {
    if (!selectedCadet) return
    const tplItems = templateItems.rows.filter((i) => i.template_id === templateId).sort((a, b) => a.sort - b.sort)
    const cl = await checklists.insert({
      cadet_id: selectedCadet, template_id: templateId,
      assigned_fto_id: personnelId, status: 'in_progress',
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    } as any)
    for (const [i, ti] of tplItems.entries()) {
      await items.insert({
        checklist_id: cl.id, label: ti.label, sort: ti.sort || i,
        completed: false, completed_on: null, completed_by: '', comments: '', eval_notes: '',
      } as any)
    }
  }

  if (!canView) {
    return (
      <div>
        <PageHeader eyebrow="Training" title="FTO Checklists" />
        <EmptyState title="No access" sub="You do not have permission to view FTO checklists. Access is granted to the FTO subdivision and authorized roles." />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        eyebrow="Training"
        title="FTO Checklists"
        sub="Per-cadet training checklists generated from configurable templates. Checklists remain available after graduation as part of the training record."
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* cadet selector */}
        <div className="lg:col-span-1">
          <div className="eyebrow mb-3">Cadets</div>
          <div className="card divide-y divide-lineSoft/60 max-h-[560px] overflow-y-auto">
            {cadets.map((c) => {
              const cl = checklists.rows.find((x) => x.cadet_id === c.id)
              const cnt = cl ? items.rows.filter((i) => i.checklist_id === cl.id && i.completed).length : 0
              const tot = cl ? items.rows.filter((i) => i.checklist_id === cl.id).length : 0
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
                    <div className="text-[11px] text-muted">
                      {cl ? `${cnt}/${tot} tasks` : 'No checklist'}
                    </div>
                  </div>
                  {cl && (
                    <span className={`chip ${cl.status === 'completed' ? 'bg-sage/15 text-sage' : 'bg-amber/15 text-amber'} border border-black/5`}>
                      {cl.status === 'completed' ? 'Done' : `${pctFor(cl.id)}%`}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* checklist detail */}
        <div className="lg:col-span-3">
          {!selectedCadet ? (
            <EmptyState title="Select a cadet" sub="Choose a cadet to view or create their training checklist." />
          ) : !cadetChecklist ? (
            <div>
              <div className="eyebrow mb-3">Create checklist</div>
              <div className="card p-6">
                <p className="text-[13px] text-inkSoft mb-4">
                  No checklist exists for {db?.personnel.find((x) => x.id === selectedCadet)?.fullName} yet.
                  Generate one from a template:
                </p>
                {templates.rows.filter((t) => t.active).length === 0 ? (
                  <EmptyState title="No templates" sub="An administrator must create a checklist template first." />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {templates.rows.filter((t) => t.active).map((t) => (
                      <button
                        key={t.id}
                        onClick={() => canManage && createChecklistFromTemplate(t.id)}
                        disabled={!canManage}
                        className="text-left border border-line rounded-xl p-4 hover:border-accent/40 hover:bg-accentSoft/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <div className="font-semibold text-[13.5px] text-ink">{t.name}</div>
                        <div className="text-[12px] text-muted mt-1">{t.description || '·'}</div>
                        <div className="text-[11px] text-accent mt-2">{templateItems.rows.filter((i) => i.template_id === t.id).length} tasks</div>
                      </button>
                    ))}
                  </div>
                )}
                {!canManage && <p className="text-[11.5px] text-muted mt-3">You can view checklists but need the manage permission to create them.</p>}
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <div className="eyebrow">
                  {db?.personnel.find((x) => x.id === selectedCadet)?.fullName} · {done}/{taskItems.length} tasks complete ({pct}%)
                </div>
                <div className="flex items-center gap-2">
                  {canManage && cadetChecklist.status !== 'completed' && taskItems.length > 0 && done === taskItems.length && evalScored === evalItems.length && (
                    <button className="btn-ghost btn-sm" onClick={() => checklists.update(cadetChecklist.id, { status: 'completed', updated_at: new Date().toISOString() } as any)}>
                      Mark checklist complete
                    </button>
                  )}
                  <span className={`chip ${cadetChecklist.status === 'completed' ? 'bg-sage/15 text-sage' : 'bg-amber/15 text-amber'} border border-black/5`}>
                    {cadetChecklist.status === 'completed' ? 'Completed' : 'In progress'}
                  </span>
                </div>
              </div>

              {/* progress bar */}
              <div className="h-1.5 bg-lineSoft rounded-full overflow-hidden mb-4">
                <div className="h-full bg-sage transition-all" style={{ width: `${pct}%` }} />
              </div>

              {/* session report · required before checking items off */}
              {canManage && (
                <div className="mb-4 flex items-center gap-3 flex-wrap rounded-xl border border-lineSoft bg-ivory/40 px-4 py-3">
                  <span className="text-[12px] font-semibold text-inkSoft">Ride-along report</span>
                  <select
                    className="input !w-auto !py-1.5 text-[13px]"
                    value={sessionReportId}
                    onChange={(e) => setSessionReportId(e.target.value)}
                  >
                    <option value="">· Select report for this session ·</option>
                    {cadetReports.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.session_label || 'Report'} · {formatDate(r.report_date)} · {personName(r.fto_id)}
                      </option>
                    ))}
                  </select>
                  <button className="btn-ghost btn-sm" onClick={() => setReportOpen(true)}>
                    <Plus size={12} /> New report
                  </button>
                  {!sessionReportId && (
                    <span className="text-[11.5px] text-amber">Select or file a report before checking items off.</span>
                  )}
                </div>
              )}

              {/* grouped training tasks */}
              <div className="rounded-2xl border border-line bg-surface/70 p-4 sm:p-5 space-y-7">
                {taskGroups.map((g) => (
                  <div key={g.label}>
                    <div className="eyebrow mb-2.5">{g.label}</div>
                    <div className="space-y-2">
                      {g.items.map((item) => (
                        <ChecklistItemRow
                          key={item.id}
                          item={item}
                          canManage={canManage}
                          ftoName={personName(item.completed_by || null)}
                          reportName={reportLabel(item.report_id)}
                          onToggle={() => tryToggle(item)}
                          onSave={async (patch) => items.update(item.id, patch as any)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
                {taskItems.length === 0 && <div className="px-4 py-6 text-[13px] text-muted text-center">This checklist has no task items.</div>}
              </div>

              {/* final ride-along evaluation · locked until tasks done */}
              <div className="mt-6 rounded-2xl border border-line bg-surface/70 p-5">
                <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
                  <div className="eyebrow">Final ride-along evaluation</div>
                  {evalPass !== null && (
                    <span className={`chip border border-black/5 ${evalPass ? 'bg-sage/15 text-sage' : 'bg-brick/15 text-brick'}`}>
                      {evalPass ? `PASS · ${evalTotal}/40` : `NO PASS · ${evalTotal}/40`}
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-muted mb-4">
                  Score each category out of 10 · 70% (28/40) required to pass · unlocks when every training task is complete.
                </p>
                {!allTasksDone ? (
                  <div className="rounded-xl border border-dashed border-line bg-ivory/40 px-4 py-7 text-center">
                    <Lock size={16} className="mx-auto text-muted mb-2" />
                    <div className="text-[13px] font-medium text-inkSoft">Evaluation locked</div>
                    <div className="text-[12px] text-muted mt-0.5">Complete all {taskItems.length} training tasks to unlock the final ride-along.</div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      {evalItems.map((ev) => (
                        <EvalScoreBox
                          key={ev.id}
                          item={ev}
                          canManage={canManage}
                          onSave={(score) => saveEvalScore(ev, score)}
                        />
                      ))}
                    </div>
                    <div className="mt-4 flex items-center justify-between text-[12.5px]">
                      <span className="text-muted">Total · {evalScored}/{evalItems.length} scored</span>
                      <span className={`font-semibold ${evalPass === true ? 'text-sage' : evalPass === false ? 'text-brick' : 'text-inkSoft'}`}>
                        {evalTotal}/40{evalPass === null ? ' · 28 needed to pass' : ''}
                      </span>
                    </div>
                  </>
                )}
              </div>
              <p className="text-[11px] text-muted mt-2">FTO: {personName(cadetChecklist.assigned_fto_id)}</p>
            </div>
          )}
        </div>
      </div>

      {/* template admin */}
      {canAdminTemplates && (
        <div className="mt-10">
          <div className="flex items-center justify-between mb-4">
            <div className="eyebrow">Checklist templates</div>
            <button className="btn-ghost btn-sm" onClick={() => setEditingTemplate('new')}><Plus size={13} /> New template</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templates.rows.map((t) => (
              <div key={t.id} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[13.5px] text-ink">{t.name}</div>
                    <div className="text-[12px] text-muted mt-0.5">{t.description || '·'}</div>
                    <div className="text-[11px] text-muted mt-1">{templateItems.rows.filter((i) => i.template_id === t.id).length} items{t.active ? '' : ' · inactive'}</div>
                  </div>
                  <div className="flex gap-1">
                    <button className="btn-ghost btn-sm" onClick={() => setEditingTemplate(t)}><Pencil size={12} /></button>
                    <button className="btn-ghost btn-sm text-red" onClick={() => templates.remove(t.id)}><Trash2 size={12} /></button>
                  </div>
                </div>
              </div>
            ))}
            {templates.rows.length === 0 && <EmptyState title="No templates" sub="Create a template to generate cadet checklists." />}
          </div>
        </div>
      )}

      {/* report required before check-offs */}
      <Modal open={needReportOpen} onClose={() => setNeedReportOpen(false)} title="Report required">
        <p className="text-[13px] text-inkSoft leading-relaxed">
          Every ride-along session needs an FTO report on file. Select an existing report above or file a new one, then check items off.
        </p>
        <div className="flex justify-end gap-2 mt-5">
          <button className="btn-ghost" onClick={() => setNeedReportOpen(false)}>Cancel</button>
          <button className="btn-primary" onClick={() => { setNeedReportOpen(false); setReportOpen(true) }}>File report</button>
        </div>
      </Modal>

      {/* quick report · FTO is always the logged-in user · checklist coverage mirrors the cadet's checklist */}
      <ReportModal
        open={reportOpen}
        initial={null}
        defaultFto={personnelId}
        actor={userProfile?.display_name || 'FTO'}
        taskItems={taskItems}
        itemChecked={(i) => reportPending[i.id] ?? (sessionReportId ? i.report_id === sessionReportId && i.completed : false)}
        onItemToggle={(i) => {
          const cur = reportPending[i.id] ?? (sessionReportId ? i.report_id === sessionReportId && i.completed : false)
          setReportPending((p) => ({ ...p, [i.id]: !cur }))
        }}
        onClose={() => { setReportOpen(false); setReportPending({}) }}
        onSave={async (row) => {
          const created = await reports.insert({
            ...row,
            cadet_id: selectedCadet,
            fto_id: personnelId,
            created_by: null,
          } as any)
          // apply checklist toggles queued in the modal, linked to the new report
          const today = new Date().toISOString().slice(0, 10)
          for (const [iid, on] of Object.entries(reportPending)) {
            if (on) {
              await items.update(iid, { completed: true, completed_on: today, completed_by: personnelId || '', report_id: created.id } as any)
            }
          }
          setReportPending({})
          setSessionReportId(created.id)
          setReportOpen(false)
        }}
      />

      {/* 50% cap warning */}
      <Modal open={warnOpen} onClose={() => setWarnOpen(false)} title="Checklist limit reached">
        <p className="text-[13px] text-inkSoft leading-relaxed">
          An FTO cannot complete more than 50% of a cadet's training checklist on their own.
          Lead Command must review the file and complete the remaining tasks.
        </p>
        <div className="flex justify-end mt-5">
          <button className="btn-primary" onClick={() => setWarnOpen(false)}>Understood</button>
        </div>
      </Modal>

      <TemplateModal
        open={editingTemplate !== null}
        initial={editingTemplate === 'new' ? null : editingTemplate}
        items={editingTemplate && editingTemplate !== 'new' ? templateItems.rows.filter((i) => i.template_id === editingTemplate.id).sort((a, b) => a.sort - b.sort) : []}
        onClose={() => setEditingTemplate(null)}
        onSave={async (tpl, tplItems) => {
          let tplId: string
          if (editingTemplate && editingTemplate !== 'new') {
            await templates.update(editingTemplate.id, tpl as any)
            tplId = editingTemplate.id
          } else {
            const created = await templates.insert(tpl as any)
            tplId = created.id
          }
          // Replace template items
          for (const old of templateItems.rows.filter((i) => i.template_id === tplId)) await templateItems.remove(old.id)
          for (const [i, label] of tplItems.entries()) {
            await templateItems.insert({ template_id: tplId, label, sort: i } as any)
          }
          setEditingTemplate(null)
        }}
      />
    </div>
  )

  function pctFor(clId: string) {
    const its = items.rows.filter((i) => i.checklist_id === clId)
    if (!its.length) return 0
    return Math.round((its.filter((i) => i.completed).length / its.length) * 100)
  }
}

function ChecklistItemRow({ item, canManage, ftoName, reportName, onToggle, onSave }: {
  item: FtoChecklistItemRow
  canManage: boolean
  ftoName: string
  reportName?: string | null
  onToggle: () => void
  onSave: (patch: Partial<FtoChecklistItemRow>) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [comments, setComments] = useState(item.comments)
  const [evalNotes, setEvalNotes] = useState(item.eval_notes)

  return (
    <div className="rounded-xl border border-lineSoft/70 bg-ivory/40 px-4 py-3 flex items-start gap-3">
      <button
        onClick={canManage ? onToggle : undefined}
        disabled={!canManage}
        className={`mt-0.5 shrink-0 ${canManage ? 'cursor-pointer' : 'cursor-default'}`}
        title={canManage ? 'Toggle completion' : ''}
      >
        {item.completed
          ? <CheckCircle2 size={18} className="text-sage" />
          : <Circle size={18} className="text-muted/50" />}
      </button>
      <div className="flex-1 min-w-0">
        <div className={`text-[13.5px] font-medium ${item.completed ? 'text-muted line-through' : 'text-ink'}`}>{item.label}</div>
        {item.completed && (
          <div className="text-[11.5px] text-muted mt-0.5">
            Completed {item.completed_on ? formatDate(item.completed_on) : ''}{ftoName ? ` · ${ftoName}` : ''}{reportName ? ` · ${reportName}` : ''}
          </div>
        )}
        {(item.comments || item.eval_notes) && !editing && (
          <div className="text-[12px] text-inkSoft mt-1">
            {item.comments && <div>{item.comments}</div>}
            {item.eval_notes && <div className="text-muted">Eval: {item.eval_notes}</div>}
          </div>
        )}
        {editing && (
          <div className="mt-2 space-y-2">
            <input className="input" placeholder="Comments" value={comments} onChange={(e) => setComments(e.target.value)} />
            <input className="input" placeholder="Evaluation notes" value={evalNotes} onChange={(e) => setEvalNotes(e.target.value)} />
            <div className="flex gap-2">
              <button className="btn-primary btn-sm" onClick={async () => { await onSave({ comments, eval_notes: evalNotes }); setEditing(false) }}>Save</button>
              <button className="btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </div>
        )}
      </div>
      {canManage && !editing && (
        <button className="btn-ghost btn-sm shrink-0" onClick={() => setEditing(true)}><Pencil size={12} /></button>
      )}
    </div>
  )
}

// ─── ride-along score box (/10) ──────────────────────────────────────────────

function EvalScoreBox({ item, canManage, onSave }: {
  item: FtoChecklistItemRow
  canManage: boolean
  onSave: (score: number | null) => Promise<void>
}) {
  const [val, setVal] = useState(item.score != null ? String(item.score) : '')
  const [dirty, setDirty] = useState(false)
  // strip the "Final Ride-Along ·" prefix and "(10 pts)" suffix for display
  const label = item.label
    .replace(/^final ride-along\s*·\s*/i, '')
    .replace(/\s*\(10 pts\)\s*/i, '')

  const commit = async () => {
    if (!dirty) return
    const n = val.trim() === '' ? null : Math.max(0, Math.min(10, Math.round(Number(val) || 0)))
    setDirty(false)
    if ((item.score ?? null) !== n) await onSave(n)
  }

  return (
    <div className="rounded-xl border border-lineSoft/70 bg-ivory/40 px-4 py-3">
      <div className="text-[12px] font-semibold text-inkSoft mb-2">{label}</div>
      <div className="flex items-center gap-2">
        <input
          type="number" min={0} max={10} step={1}
          className="input w-20 text-center"
          placeholder="/10"
          value={val}
          disabled={!canManage}
          onChange={(e) => { setVal(e.target.value); setDirty(true) }}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        />
        <span className="text-[12px] text-muted">/ 10</span>
      </div>
    </div>
  )
}

function TemplateModal({ open, initial, items, onClose, onSave }: {
  open: boolean
  initial: FtoChecklistTemplateRow | null
  items: FtoChecklistTemplateItemRow[]
  onClose: () => void
  onSave: (tpl: Partial<FtoChecklistTemplateRow>, tplItems: string[]) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [active, setActive] = useState(true)
  const [itemText, setItemText] = useState('')
  const [itemList, setItemList] = useState<string[]>([])
  const [loaded, setLoaded] = useState(false)

  if (open && !loaded) {
    setLoaded(true)
    setName(initial?.name ?? '')
    setDescription(initial?.description ?? '')
    setActive(initial?.active ?? true)
    setItemList(items.map((i) => i.label))
    setItemText('')
  }
  if (!open && loaded) setLoaded(false)

  return (
    <Modal open={open} onClose={onClose} title={initial ? 'Edit template' : 'New checklist template'} wide>
      <div className="space-y-4">
        <Field label="Template name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Standard Field Training" /></Field>
        <Field label="Description"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <label className="flex items-center gap-2 text-[13px] text-inkSoft">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active (available for new checklists)
        </label>
        <Field label="Checklist items">
          <div className="space-y-2">
            {itemList.map((label, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="text-[12px] text-muted w-5">{i + 1}.</span>
                <input className="input flex-1" value={label} onChange={(e) => setItemList(itemList.map((l, j) => j === i ? e.target.value : l))} />
                <button className="btn-ghost btn-sm text-red" onClick={() => setItemList(itemList.filter((_, j) => j !== i))}><Trash2 size={12} /></button>
              </div>
            ))}
            <div className="flex gap-2">
              <input className="input flex-1" value={itemText} onChange={(e) => setItemText(e.target.value)} placeholder="Add an item…" onKeyDown={(e) => { if (e.key === 'Enter' && itemText.trim()) { setItemList([...itemList, itemText.trim()]); setItemText('') } }} />
              <button className="btn-ghost btn-sm" onClick={() => { if (itemText.trim()) { setItemList([...itemList, itemText.trim()]); setItemText('') } }}><Plus size={13} /></button>
            </div>
          </div>
        </Field>
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={!name.trim()} onClick={() => onSave({ name: name.trim(), description, active, created_at: initial?.created_at ?? new Date().toISOString() }, itemList.filter(Boolean))}>Save template</button>
        </div>
      </div>
    </Modal>
  )
}
