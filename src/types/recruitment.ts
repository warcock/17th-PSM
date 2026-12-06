// ─── Schema v2 recruitment row types (snake_case = table shape) ──────────────

export type ApplicationStatus =
  | 'submitted' | 'under_review' | 'awaiting_interview' | 'interview_scheduled'
  | 'interview_completed' | 'accepted' | 'denied' | 'withdrawn'

export interface ApplicationRow {
  id: string
  applicant_name: string
  discord_username: string
  discord_id: string
  applied_at: string
  age: number | null
  region: string
  timezone: string
  status: ApplicationStatus
  responses: Record<string, string>
  assigned_interviewer: string
  final_decision: string
  decided_by: string
  decided_at: string | null
  cadet_id: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface ApplicationInterviewRow {
  id: string
  application_id: string
  interviewer_name: string
  scheduled_at: string | null
  completed_at: string | null
  result: string
  notes: string
  created_at: string
}

export interface ApplicationReviewRow {
  id: string
  application_id: string
  reviewer_name: string
  rating: number | null
  comments: string
  created_at: string
}

export interface ApplicantRestrictionRow {
  id: string
  application_id: string | null
  applicant_name: string
  discord_id: string
  denied_on: string
  reason: string
  issued_by: string
  eligible_on: string
  active: boolean
  notes: string
  created_at: string
}

export type TraineeStatus = 'waiting' | 'in_training' | 'completed' | 'removed'

export interface TraineeQueueRow {
  id: string
  personnel_id: string
  status: TraineeStatus
  added_at: string
  timezone: string
  availability: string
  notes: string
  assigned_fto_id: string | null
  started_at: string | null
  completed_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

// ─── Labels & derived helpers ────────────────────────────────────────────────

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  awaiting_interview: 'Awaiting Interview',
  interview_scheduled: 'Interview Scheduled',
  interview_completed: 'Interview Completed',
  accepted: 'Accepted',
  denied: 'Denied',
  withdrawn: 'Withdrawn',
}

export const APPLICATION_STATUS_ORDER: ApplicationStatus[] = [
  'submitted', 'under_review', 'awaiting_interview', 'interview_scheduled',
  'interview_completed', 'accepted', 'denied', 'withdrawn',
]

export const TRAINEE_STATUS_LABELS: Record<TraineeStatus, string> = {
  waiting: 'Waiting', in_training: 'In Training', completed: 'Completed', removed: 'Removed',
}

/** Human waiting duration, e.g. "45 minutes", "2 days", "3 weeks". */
export function waitingDuration(fromISO: string, now: Date = new Date()): string {
  const ms = now.getTime() - new Date(fromISO).getTime()
  if (ms < 0) return 'just now'
  const mins = Math.floor(ms / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'}`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'}`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} day${days === 1 ? '' : 's'}`
  const weeks = Math.floor(days / 7)
  if (weeks < 5) return `${weeks} week${weeks === 1 ? '' : 's'}`
  const months = Math.floor(days / 30)
  return `${months} month${months === 1 ? '' : 's'}`
}

/** Local time in an IANA timezone, e.g. "14:32". Empty string when invalid. */
export function timezoneLocalTime(tz: string, now: Date = new Date()): string {
  if (!tz) return ''
  try {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(now)
  } catch {
    return ''
  }
}

/** UTC offset label for an IANA timezone, e.g. "UTC+7" or "UTC-5". */
export function utcOffsetLabel(tz: string, now: Date = new Date()): string {
  if (!tz) return ''
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(now)
    const name = parts.find((p) => p.type === 'timeZoneName')?.value || ''
    return name.startsWith('GMT') ? name.replace('GMT', 'UTC') : name
  } catch {
    return ''
  }
}

export const RESTRICTION_DAYS = 14

export function restrictionEligibleOn(deniedOn: string): string {
  const d = new Date(deniedOn + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + RESTRICTION_DAYS)
  return d.toISOString().slice(0, 10)
}

export type RestrictionDisplay = 'Active Restriction' | 'Eligible to Reapply' | 'Expired'

export function restrictionStatus(r: ApplicantRestrictionRow, now: Date = new Date()): RestrictionDisplay {
  if (!r.active) return 'Expired'
  const today = now.toISOString().slice(0, 10)
  return today >= r.eligible_on ? 'Eligible to Reapply' : 'Active Restriction'
}

export function restrictionDaysRemaining(r: ApplicantRestrictionRow, now: Date = new Date()): number {
  const ms = new Date(r.eligible_on + 'T00:00:00Z').getTime() - now.getTime()
  return Math.max(0, Math.ceil(ms / 86400000))
}
