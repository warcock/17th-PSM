import React, { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react'
import { Database, emptyDatabase } from '../types'
import { buildSeedDatabase } from './seed'
import { isDevelopmentMode, supabase } from './supabase'
import { supabaseStore } from './supabaseStore'

const STORAGE_KEY = 'sasp-pms-v2'

interface StoreContextValue {
  db: Database | null
  loading: boolean
  source: 'local' | 'supabase'
  /** Apply a mutation to the database; persists and triggers re-render. */
  mutate: (fn: (draft: Database) => void, audit?: { actor: string; action: string; entity: string; entityId?: string | null; summary?: string }) => void
  reset: () => void
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined)

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v))
}

function loadLocal(): Database {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Database
      if (parsed && Array.isArray(parsed.personnel)) {
        // merge defaults for forward-compat
        const base = emptyDatabase()
        return { ...base, ...parsed, settings: { ...base.settings, ...(parsed.settings || {}) }, seq: { ...base.seq, ...(parsed.seq || {}) } }
      }
    }
  } catch (e) {
    console.error('Failed to load local database', e)
  }
  return buildSeedDatabase()
}

function saveLocal(db: Database) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
  } catch (e) {
    console.error('Failed to save local database', e)
  }
}

export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<Database | null>(null)
  const [loading, setLoading] = useState(true)
  const dbRef = useRef<Database | null>(null)
  dbRef.current = db

  const load = useCallback(async () => {
    setLoading(true)
    if (isDevelopmentMode) {
      setDb(loadLocal())
      setLoading(false)
      return
    }
    try {
      const remote = await supabaseStore.load()
      setDb(remote ?? buildSeedDatabase())
    } catch (e) {
      console.error('Supabase load failed', e)
      setDb(buildSeedDatabase())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Reload remote data when the auth session changes (sign-in / sign-out)
  useEffect(() => {
    if (isDevelopmentMode || !supabase?.auth) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        load()
      }
    })
    return () => subscription.unsubscribe()
  }, [load])

  // Synchronous, StrictMode-safe mutation: compute the next database outside
  // of setState updaters so side effects (id generation, persistence) run once.
  const mutate = useCallback(
    (fn: (draft: Database) => void, audit?: { actor: string; action: string; entity: string; entityId?: string | null; summary?: string }) => {
      const prev = dbRef.current
      if (!prev) return
      const draft = clone(prev)
      fn(draft)
      if (audit) {
        draft.audit.unshift({
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          actor: audit.actor,
          action: audit.action,
          entity: audit.entity,
          entityId: audit.entityId ?? null,
          summary: audit.summary || audit.action,
          before: null,
          after: null,
          at: new Date().toISOString(),
        })
        if (draft.audit.length > 2000) draft.audit.length = 2000
      }
      dbRef.current = draft
      setDb(draft)
      if (isDevelopmentMode) {
        saveLocal(draft)
      } else {
        supabaseStore.persist(draft, prev).catch((e) => console.error('Supabase persist failed', e))
      }
    },
    []
  )

  const reset = useCallback(() => {
    const prev = dbRef.current ?? emptyDatabase()
    const fresh = buildSeedDatabase()
    dbRef.current = fresh
    setDb(fresh)
    if (isDevelopmentMode) {
      saveLocal(fresh)
    } else {
      supabaseStore.persist(fresh, prev).catch((e) => console.error('Supabase seed persist failed', e))
    }
  }, [])

  const value = useMemo<StoreContextValue>(
    () => ({ db, loading, source: (isDevelopmentMode ? 'local' : 'supabase') as 'local' | 'supabase', mutate, reset }),
    [db, loading, mutate, reset]
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useDatabase() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useDatabase must be used within DatabaseProvider')
  return ctx
}
