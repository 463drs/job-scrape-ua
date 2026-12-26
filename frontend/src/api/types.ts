// Shapes the backend is expected to return. Names follow the planned schema.

export type Source = 'djinni' | 'robota' | 'workua' | 'dou'

export const SOURCES: Record<Source, string> = {
  djinni: 'Djinni',
  robota: 'robota.ua',
  workua: 'Work.ua',
  dou: 'DOU',
}

/** A label our platform assigns to a job. A job can have any number of them. */
export type Tag = {
  id: string
  name: string
  /** Only used to group tags in the UI and in filters. */
  group: string
}

/** One listing on one site. */
export type JobPosting = {
  id: string
  source: Source
  url: string
  postedAt: string
  /** Searches that found this listing. */
  searchIds: string[]
}

/** Deduplicated vacancy: one or more postings of the same opening. */
export type Job = {
  id: string
  title: string
  company: string
  location: string
  salary: string | null
  description: string
  postedAt: string
  hidden: boolean
  tagIds: string[]
  postings: JobPosting[]
}

/** What to collect from the sites, e.g. "Python backend junior". */
export type SearchProfile = {
  id: string
  title: string
  sources: Source[]
  lastRun: SearchRun | null
}

export type SearchRun = {
  status: 'running' | 'done' | 'failed'
  startedAt: string
  found: number
  added: number
}

export type ApplicationStatus =
  | 'applied'
  | 'replied'
  | 'interview'
  | 'offer'
  | 'rejected'

export const STATUSES: Record<ApplicationStatus, string> = {
  applied: 'Applied',
  replied: 'Replied',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
}

export type ApplicationEvent = {
  id: string
  /** 'note' leaves the application status unchanged. */
  type: ApplicationStatus | 'note'
  date: string
  text: string
}

export type JobApplication = {
  id: string
  jobId: string
  jobTitle: string
  company: string
  status: ApplicationStatus
  resume: string
  message: string
  notes: string
  events: ApplicationEvent[]
}
