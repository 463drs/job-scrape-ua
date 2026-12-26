// Shapes returned by the backend (backend/app/api.py).

export type Source = 'djinni' | 'dou' | 'robota_ua' | 'work_ua'

export const SOURCES: Record<Source, string> = {
  djinni: 'Djinni',
  dou: 'DOU',
  robota_ua: 'robota.ua',
  work_ua: 'Work.ua',
}

/** A site that can be searched. */
export type Site = {
  source: Source
  /** Category filter: value -> name. */
  categories: Record<string, string>
}

export type WorkFormat = 'office' | 'hybrid' | 'remote' | 'flexible'

export const WORK_FORMATS: Record<WorkFormat, string> = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  office: 'Office',
  flexible: 'Office or remote',
}

/** A label our platform assigns to a job. A job can have any number of them. */
export type Tag = {
  id: string
  name: string
  /** Only used to group tags in the UI and in filters. */
  group: string
}

export type Salary = {
  min: number | null
  max: number | null
  currency: 'UAH' | 'USD' | 'EUR'
  is_net: boolean | null
}

/** One listing on one site. */
export type JobPosting = {
  id: number
  source: Source
  url: string
  published_at: string | null
  closed_at: string | null
}

export type JobState = 'new' | 'saved' | 'hidden'

/** Deduplicated vacancy: one or more postings of the same opening. */
export type Job = {
  id: number
  state: JobState
  is_seen: boolean
  is_closed: boolean
  title: string
  company_name: string | null
  published_at: string
  work_format: WorkFormat | null
  /** ISO 3166 alpha-3 */
  countries: string[]
  cities: string[]
  salary: Salary | null
  tag_ids: string[]
  search_ids: number[]
  postings: JobPosting[]
}

export type JobDetails = Job & { description: string }

/** What to search for on one site. With both fields set, both must match. */
export type Query = { category?: string | null; keywords?: string | null }

/** The latest run of one query on one site. */
export type SearchRun = {
  source: Source
  query: Query
  status: 'queued' | 'running' | 'done' | 'failed'
  error: string | null
  created_at: string
  found: number
  added: number
}

/** A named set of queries, e.g. "Backend". */
export type SearchProfile = {
  id: number
  name: string
  queries: Partial<Record<Source, Query[]>>
  interval_hours: number
  is_active: boolean
  runs: SearchRun[]
}

export type Resume = { id: number; name: string }

export type ApplicationStatus =
  | 'applied'
  | 'replied'
  | 'test_task'
  | 'interview'
  | 'offer'
  | 'rejected'
  | 'withdrawn'

export const STATUSES: Record<ApplicationStatus, string> = {
  applied: 'Applied',
  replied: 'Replied',
  test_task: 'Test task',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
}

export type EventKind = ApplicationStatus | 'note'

export const EVENT_KINDS: Record<EventKind, string> = { ...STATUSES, note: 'Note' }

export type ApplicationEvent = {
  id: number
  kind: EventKind
  note: string | null
  happens_at: string
}

export type JobApplication = {
  id: number
  job_id: number
  job_title: string
  company_name: string | null
  source: Source
  status: ApplicationStatus
  resume_id: number | null
  message: string | null
  description_snapshot: string
  applied_at: string
  /** In the order they were added. */
  events: ApplicationEvent[]
}
