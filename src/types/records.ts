// ─── Schema v2 dossier module row types (snake_case = table shape) ───────────
// These modules persist via direct Supabase calls (see lib/moduleDb.ts),
// separate from the in-memory Database diff store.

export interface CertificationTypeRow {
  id: string
  name: string
  description: string
  requires_expiry: boolean
  active: boolean
  sort: number
}

export type CertificationStatus = 'not_started' | 'in_progress' | 'completed' | 'expired' | 'revoked'

export interface PersonnelCertificationRow {
  id: string
  personnel_id: string
  certification_type_id: string
  custom_name: string
  status: CertificationStatus
  completed_on: string | null
  issued_by: string
  expires_on: string | null
  document_name: string
  notes: string
  created_by: string | null
  created_at: string
  updated_at: string
}

export type PerformanceRecordType =
  | 'performance_review'
  | 'supervisor_evaluation'
  | 'cadet_review'
  | 'commendation'

export interface PerformanceRecordRow {
  id: string
  personnel_id: string
  record_type: PerformanceRecordType
  record_date: string
  submitted_by: string
  description: string
  outcome: string
  par_id: string | null
  document_name: string
  restricted: boolean
  created_by: string | null
  created_at: string
}

export type LoaStatus = 'requested' | 'approved' | 'active' | 'returned' | 'denied' | 'cancelled'

export interface LoaHistoryRow {
  id: string
  personnel_id: string
  par_id: string | null
  request_date: string
  start_date: string | null
  expected_return: string | null
  actual_return: string | null
  reason: string
  approved_by: string
  status: LoaStatus
  notes: string
  created_at: string
  updated_at: string
}

export interface HrNoteRow {
  id: string
  personnel_id: string
  body: string
  author_name: string
  author_user_id: string | null
  created_at: string
  updated_at: string
}

export interface HrNoteRevisionRow {
  id: string
  note_id: string
  body: string
  edited_by: string | null
  edited_by_name: string
  edited_at: string
}

export type AccessLevel = 'view' | 'personal' | 'edit'

export interface AccessGrantRow {
  id: string
  personnel_id: string
  grantee_user_id: string | null
  grantee_personnel_id: string | null
  access: AccessLevel
  granted_by: string | null
  note: string
  created_at: string
}

// ─── Schema v2 archive (separation events) ───────────────────────────────────

export type SeparationType = 'resignation' | 'termination'

export interface SeparationEventRow {
  id: string
  personnel_id: string
  type: SeparationType
  separated_on: string
  reason: string
  par_id: string | null
  authority: string
  reinstated_on: string | null
  reinstated_by: string
  notes: string
  created_by: string | null
  created_at: string
}

// ─── Schema v2 trooper hours ─────────────────────────────────────────────────

export interface TrooperHoursRow {
  id: string
  personnel_id: string
  week_start: string // Monday (ISO date) the hours count toward
  hours: number
  minutes: number
  note: string
  logged_by: string
  created_at?: string
}
