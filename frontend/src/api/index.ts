// The only module the UI talks to for data. To connect the real backend,
// replace the bodies of the query and mutation functions with fetch calls.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toDateInput } from '@/lib/dates'
import * as db from './mock'
import type { ApplicationEvent, JobApplication, SearchProfile } from './types'

export * from './types'

const copy = <T>(value: T) => Promise.resolve(structuredClone(value))

const find = <T extends { id: string }>(items: T[], id: string) => {
  const item = items.find((x) => x.id === id)
  if (!item) throw new Error(`Not found: ${id}`)
  return item
}

export const useTags = () =>
  useQuery({ queryKey: ['tags'], queryFn: () => copy(db.tags) })

export const useJobs = () =>
  useQuery({ queryKey: ['jobs'], queryFn: () => copy(db.jobs) })

export const useSearches = () =>
  useQuery({
    queryKey: ['searches'],
    queryFn: () => copy(db.searches),
    refetchInterval: (query) =>
      query.state.data?.some((s) => s.lastRun?.status === 'running') ? 1000 : false,
  })

export const useApplications = () =>
  useQuery({ queryKey: ['applications'], queryFn: () => copy(db.applications) })

function useMockMutation<Input, Output>(key: string, run: (input: Input) => Output) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: Input) => run(input),
    onSuccess: () => client.invalidateQueries({ queryKey: [key] }),
  })
}

export const useSetJobHidden = () =>
  useMockMutation('jobs', ({ id, hidden }: { id: string; hidden: boolean }) => {
    find(db.jobs, id).hidden = hidden
  })

export const useCreateSearch = () =>
  useMockMutation('searches', (input: Pick<SearchProfile, 'title' | 'sources'>) => {
    db.searches.push({ id: crypto.randomUUID(), lastRun: null, ...input })
  })

export const useDeleteSearch = () =>
  useMockMutation('searches', (id: string) => {
    db.searches.splice(db.searches.indexOf(find(db.searches, id)), 1)
  })

export const useRunSearch = () =>
  useMockMutation('searches', (id: string) => {
    const search = find(db.searches, id)
    const run = { startedAt: new Date().toISOString(), found: 0, added: 0 }
    search.lastRun = { ...run, status: 'running' }
    setTimeout(() => {
      search.lastRun = { ...run, status: 'done', found: 12 }
    }, 2500)
  })

export const useCreateApplication = () =>
  useMockMutation(
    'applications',
    (input: { jobId: string; resume: string; message: string; notes: string }) => {
      const job = find(db.jobs, input.jobId)
      db.applications.unshift({
        ...input,
        id: crypto.randomUUID(),
        jobTitle: job.title,
        company: job.company,
        status: 'applied',
        events: [
          { id: crypto.randomUUID(), type: 'applied', date: new Date().toISOString(), text: '' },
        ],
      })
    },
  )

export const useUpdateApplication = () =>
  useMockMutation(
    'applications',
    ({ id, ...changes }: Pick<JobApplication, 'id' | 'resume' | 'message' | 'notes'>) => {
      Object.assign(find(db.applications, id), changes)
    },
  )

/** Adds an event; the application status follows the latest non-note event. */
export const useAddEvent = () =>
  useMockMutation(
    'applications',
    ({ id, ...event }: { id: string } & Omit<ApplicationEvent, 'id'>) => {
      const application = find(db.applications, id)
      application.events.push({ id: crypto.randomUUID(), ...event })
      // By calendar day only: same-day events keep the order they were added in.
      application.events.sort((a, b) => toDateInput(a.date).localeCompare(toDateInput(b.date)))
      application.status = db.statusOf(application.events)
    },
  )
