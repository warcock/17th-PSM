import { useCallback, useEffect, useState } from 'react'
import { supabase, isDevelopmentMode } from './supabase'

// ─── Generic module-table data access ────────────────────────────────────────
// Schema-v2 modules persist via direct Supabase calls (per project decision),
// NOT through the in-memory Database diff store. In demo mode each table is
// mirrored to localStorage so the UI remains fully functional offline.

function devKey(table: string) {
  return `sasp-mod-${table}-v1`
}

function devAll<T>(table: string): T[] {
  try {
    const raw = localStorage.getItem(devKey(table))
    return raw ? (JSON.parse(raw) as T[]) : []
  } catch {
    return []
  }
}

function devSave<T>(table: string, rows: T[]) {
  try { localStorage.setItem(devKey(table), JSON.stringify(rows)) } catch { /* ignore */ }
}

export interface ModuleTable<T extends { id: string }> {
  rows: T[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  insert: (row: Omit<T, 'id'> & { id?: string }) => Promise<T>
  update: (id: string, patch: Partial<T>) => Promise<void>
  remove: (id: string) => Promise<void>
}

export function useModuleTable<T extends { id: string }>(table: string): ModuleTable<T> {
  const [rows, setRows] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      if (isDevelopmentMode) {
        setRows(devAll<T>(table))
      } else {
        const { data, error: err } = await supabase.from(table).select('*')
        if (err) throw err
        setRows((data || []) as T[])
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [table])

  useEffect(() => { void refresh() }, [refresh])

  const insert = useCallback(async (row: Omit<T, 'id'> & { id?: string }): Promise<T> => {
    const full = { id: row.id || crypto.randomUUID(), ...row } as T
    if (isDevelopmentMode) {
      const next = [...devAll<T>(table), full]
      devSave(table, next)
      setRows(next)
      return full
    }
    const { data, error: err } = await supabase.from(table).insert(full).select().single()
    if (err) throw err
    setRows((r) => [...r, data as T])
    return data as T
  }, [table])

  const update = useCallback(async (id: string, patch: Partial<T>) => {
    if (isDevelopmentMode) {
      const next = devAll<T>(table).map((r) => (r.id === id ? { ...r, ...patch } : r))
      devSave(table, next)
      setRows(next)
      return
    }
    const { error: err } = await supabase.from(table).update(patch as any).eq('id', id)
    if (err) throw err
    setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  }, [table])

  const remove = useCallback(async (id: string) => {
    if (isDevelopmentMode) {
      const next = devAll<T>(table).filter((r) => r.id !== id)
      devSave(table, next)
      setRows(next)
      return
    }
    const { error: err } = await supabase.from(table).delete().eq('id', id)
    if (err) throw err
    setRows((r) => r.filter((x) => x.id !== id))
  }, [table])

  return { rows, loading, error, refresh, insert, update, remove }
}

/** One-off insert outside React (e.g. PAR completion side-effects). */
export async function insertModuleRow<T extends { id: string }>(table: string, row: T): Promise<void> {
  if (isDevelopmentMode) {
    devSave(table, [...devAll<T>(table), row])
    return
  }
  const { error } = await supabase.from(table).insert(row as any)
  if (error) throw error
}

/** Check record-level access (RLS-enforced server-side; always true in demo). */
export async function checkPersonnelAccess(personnelId: string, level: 'view' | 'personal' | 'edit' = 'view'): Promise<boolean> {
  if (isDevelopmentMode) return true
  const { data, error } = await supabase.rpc('has_personnel_access', { target: personnelId, level })
  if (error) {
    console.warn('has_personnel_access failed', error.message)
    return false
  }
  return !!data
}
