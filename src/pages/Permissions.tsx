import { useMemo, useState } from 'react'
import { useDatabase } from '../lib/store'
import { useAuth } from '../contexts/AuthContext'
import { PageHeader, Modal, Field } from '../components/ui'
import {
  PERMISSIONS, PermissionDef, PermissionRule, RuleScopeType,
  USER_ROLES, usePermissionMatrix,
} from '../lib/permissions'
import { ROLE_LABELS, UserRole } from '../types'
import { isDevelopmentMode, supabase } from '../lib/supabase'
import { KeyRound, Plus, Trash2, ShieldCheck, Users, Network, Globe, User } from 'lucide-react'

const SCOPE_META: Record<RuleScopeType, { label: string; icon: any }> = {
  role: { label: 'Role', icon: ShieldCheck },
  subdivision: { label: 'Subdivision', icon: Network },
  user: { label: 'User', icon: User },
  everyone: { label: 'Everyone', icon: Globe },
}

function scopeLabel(rule: PermissionRule, subdivisions: { id: string; name: string }[]): string {
  if (rule.scopeType === 'role') return `${ROLE_LABELS[rule.scopeValue as UserRole] || rule.scopeValue} role`
  if (rule.scopeType === 'subdivision') {
    const s = subdivisions.find((x) => x.id === rule.scopeValue)
    return s ? `${s.name} subdivision` : `Subdivision ${rule.scopeValue}`
  }
  if (rule.scopeType === 'user') return `User ${rule.scopeValue.slice(0, 8)}…`
  return 'All users'
}

export default function Permissions() {
  const { rules, loading, save, remove } = usePermissionMatrix()
  const { db, mutate } = useDatabase()
  const { userProfile } = useAuth()
  const [modalFor, setModalFor] = useState<PermissionDef | null>(null)
  const [msg, setMsg] = useState('')

  const subdivisions = db?.subdivisions ?? []
  const categories = useMemo(() => {
    const map = new Map<string, PermissionDef[]>()
    for (const p of PERMISSIONS) {
      const list = map.get(p.category) ?? []
      list.push(p)
      map.set(p.category, list)
    }
    return [...map.entries()]
  }, [])

  const rulesFor = (key: string) => (rules ?? []).filter((r) => r.permissionKey === key)

  const logAudit = (action: string, summary: string) => {
    if (isDevelopmentMode) {
      mutate(() => {}, {
        actor: userProfile?.display_name || 'System',
        action,
        entity: 'permission_rules',
        summary,
      })
      return
    }
    void supabase.from('audit_logs').insert({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      actor: userProfile?.display_name || 'System',
      action,
      entity: 'permission_rules',
      entity_id: null,
      summary,
      at: new Date().toISOString(),
    }).then(({ error }) => { if (error) console.error('audit insert failed', error) })
  }

  if (loading || !rules) {
    return <div className="text-[13px] text-muted py-16 text-center">Loading permission matrix…</div>
  }

  return (
    <div className="max-w-5xl">
      <PageHeader
        eyebrow="Administration"
        title="Permissions"
        sub="Configurable access matrix. Rules resolve in order: user → subdivision → role → everyone. Administrators implicitly hold every permission. Enforcement is server-side via Supabase RLS."
      />

      {msg && <div className="mb-4 rounded-lg bg-sageSoft/60 border border-sage/20 px-4 py-2.5 text-[12.5px] text-sage">{msg}</div>}

      {categories.map(([category, perms]) => (
        <section key={category} className="card mb-5 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-lineSoft flex items-center gap-2">
            <KeyRound size={14} className="text-accent" />
            <span className="eyebrow">{category}</span>
          </div>
          <div className="divide-y divide-lineSoft/60">
            {perms.map((p) => {
              const rs = rulesFor(p.key)
              return (
                <div key={p.key} className="px-5 py-3.5 flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[13.5px] font-semibold text-ink">{p.label}</span>
                      <code className="text-[10.5px] font-mono text-muted bg-ivory px-1.5 py-0.5 rounded">{p.key}</code>
                    </div>
                    <div className="text-[12px] text-muted mt-0.5">{p.description}</div>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {rs.length === 0 && <span className="chip bg-sand text-muted">No explicit grant — denied (except admins)</span>}
                      {rs.map((r) => (
                        <span
                          key={r.id}
                          className={`chip border ${r.allowed ? 'bg-sageSoft text-sage border-sage/20' : 'bg-brickSoft text-brick border-brick/20'}`}
                          title={r.note || undefined}
                        >
                          {r.allowed ? 'Allow' : 'Deny'} · {scopeLabel(r, subdivisions)}
                          <button
                            onClick={async () => { await remove(r.id); logAudit('permissions.revoke', `Revoked ${p.key} for ${scopeLabel(r, subdivisions)}`) }}
                            className="ml-1.5 hover:text-ink"
                          >
                            <Trash2 size={10} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                  <button className="btn-ghost btn-sm shrink-0" onClick={() => setModalFor(p)}>
                    <Plus size={12} /> Grant
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      ))}

      <AddRuleModal
        permission={modalFor}
        rules={rules}
        subdivisions={subdivisions}
        onClose={() => setModalFor(null)}
        onSave={async (rule) => {
          await save(rule)
          logAudit('permissions.grant', `${rule.allowed ? 'Granted' : 'Denied'} ${rule.permissionKey} → ${rule.scopeType}:${rule.scopeValue || 'everyone'}`)
          setModalFor(null)
          setMsg('Permission matrix updated.')
        }}
      />
    </div>
  )
}

function AddRuleModal({
  permission, rules, subdivisions, onClose, onSave,
}: {
  permission: PermissionDef | null
  rules: PermissionRule[]
  subdivisions: { id: string; name: string }[]
  onClose: () => void
  onSave: (r: PermissionRule) => Promise<void>
}) {
  const [scopeType, setScopeType] = useState<RuleScopeType>('role')
  const [scopeValue, setScopeValue] = useState('')
  const [allowed, setAllowed] = useState(true)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  if (!permission) return null

  const scopeOptions: { value: string; label: string }[] =
    scopeType === 'role'
      ? USER_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r as UserRole] || r }))
      : scopeType === 'subdivision'
        ? subdivisions.map((s) => ({ value: s.id, label: s.name }))
        : []

  const effectiveValue = scopeType === 'everyone' ? '' : scopeValue
  const duplicate = rules.some(
    (r) => r.permissionKey === permission.key && r.scopeType === scopeType && r.scopeValue === effectiveValue
  )

  const submit = async () => {
    if (scopeType !== 'everyone' && !effectiveValue) return
    if (duplicate) return
    setBusy(true)
    try {
      await onSave({
        id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        permissionKey: permission.key,
        scopeType,
        scopeValue: effectiveValue,
        allowed,
        note,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={!!permission} onClose={onClose} title={`Grant — ${permission.label}`}>
      <div className="space-y-4">
        <Field label="Scope">
          <div className="grid grid-cols-4 gap-1.5">
            {(Object.keys(SCOPE_META) as RuleScopeType[]).map((s) => (
              <button
                key={s}
                onClick={() => { setScopeType(s); setScopeValue('') }}
                className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2.5 text-[11px] font-medium transition-colors ${
                  scopeType === s ? 'border-accent bg-accentSoft text-accent' : 'border-lineSoft text-inkSoft hover:bg-ivory/50'
                }`}
              >
                {(() => { const I = SCOPE_META[s].icon; return <I size={14} /> })()}
                {SCOPE_META[s].label}
              </button>
            ))}
          </div>
        </Field>

        {scopeType !== 'everyone' && (
          <Field label={scopeType === 'user' ? 'Auth user ID (UUID)' : scopeType === 'role' ? 'Role' : 'Subdivision'}>
            {scopeType === 'user' ? (
              <input className="input font-mono text-[12px]" value={scopeValue} onChange={(e) => setScopeValue(e.target.value.trim())} placeholder="xxxxxxxx-xxxx-…" />
            ) : (
              <select className="input" value={scopeValue} onChange={(e) => setScopeValue(e.target.value)}>
                <option value="">Select…</option>
                {scopeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            )}
            {scopeType === 'subdivision' && subdivisions.length === 0 && (
              <div className="text-[11px] text-amber mt-1">No subdivisions found — create them under Subdivisions first.</div>
            )}
          </Field>
        )}

        {scopeType === 'everyone' && (
          <div className="rounded-lg bg-ivory border border-lineSoft px-3.5 py-2.5 text-[12px] text-muted flex items-center gap-2">
            <Users size={13} /> Applies to every signed-in user.
          </div>
        )}

        <Field label="Effect">
          <div className="grid grid-cols-2 gap-1.5">
            {([true, false] as const).map((v) => (
              <button
                key={String(v)}
                onClick={() => setAllowed(v)}
                className={`rounded-lg border px-3 py-2 text-[12.5px] font-medium transition-colors ${
                  allowed === v
                    ? v ? 'border-sage/40 bg-sageSoft text-sage' : 'border-brick/40 bg-brickSoft text-brick'
                    : 'border-lineSoft text-muted hover:bg-ivory/50'
                }`}
              >
                {v ? 'Allow' : 'Deny'}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Note (optional)">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Granted to FTO subdivision per SOP" />
        </Field>

        {duplicate && <div className="text-[12px] text-amber">A rule for this permission and scope already exists — remove it first.</div>}

        <div className="flex justify-end gap-2 pt-1">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button
            className="btn-primary"
            disabled={busy || duplicate || (scopeType !== 'everyone' && !effectiveValue)}
            onClick={submit}
          >
            {allowed ? 'Grant permission' : 'Add denial'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
