import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  ApplicationEvent,
  Job,
  JobApplication,
  JobDetails,
  JobState,
  Resume,
  SearchProfile,
  Site,
  Tag,
} from './types'

export * from './types'

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData
  const response = await fetch(`/api${path}`, {
    method,
    body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
    headers: isForm || body === undefined ? undefined : { 'Content-Type': 'application/json' },
  })
  const text = await response.text()
  if (!response.ok) {
    let detail: unknown
    try {
      detail = JSON.parse(text).detail
    } catch {
      // not JSON, e.g. the proxy cannot reach the backend
    }
    // Validation errors come as a list.
    if (Array.isArray(detail)) detail = detail.map((e) => e.msg).join('; ')
    throw new Error(typeof detail === 'string' ? detail : `The backend answered ${response.status}`)
  }
  return (text ? JSON.parse(text) : undefined) as T
}

const get = <T>(path: string) => () => request<T>('GET', path)

const isBusy = (searches: SearchProfile[] | undefined) =>
  !!searches?.some((s) => s.runs.some((r) => r.status === 'queued' || r.status === 'running'))

export const useTags = () =>
  useQuery({ queryKey: ['tags'], queryFn: get<Tag[]>('/tags'), staleTime: Infinity })

export const useSites = () =>
  useQuery({ queryKey: ['sites'], queryFn: get<Site[]>('/sites'), staleTime: Infinity })

export const useSearches = () =>
  useQuery({
    queryKey: ['searches'],
    queryFn: get<SearchProfile[]>('/searches'),
    refetchInterval: (query) => (isBusy(query.state.data) ? 2000 : 30_000),
  })

export const useJobs = () => {
  const { data: searches } = useSearches()
  return useQuery({
    queryKey: ['jobs'],
    queryFn: get<Job[]>('/jobs'),
    // New openings appear while a search is running.
    refetchInterval: isBusy(searches) ? 5000 : 30_000,
  })
}

export const useJob = (id: number) =>
  useQuery({ queryKey: ['jobs', id], queryFn: get<JobDetails>(`/jobs/${id}`) })

export const useApplications = () =>
  useQuery({ queryKey: ['applications'], queryFn: get<JobApplication[]>('/applications') })

export const useResumes = () =>
  useQuery({ queryKey: ['resumes'], queryFn: get<Resume[]>('/resumes') })

/** A mutation that reloads the queries under `key` when it succeeds. */
function useChange<Input, Output = void>(key: string, run: (input: Input) => Promise<Output>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: run,
    onSuccess: () => client.invalidateQueries({ queryKey: [key] }),
  })
}

export const useUpdateJob = () =>
  useChange('jobs', ({ id, ...patch }: { id: number; state?: JobState; is_seen?: true }) =>
    request('PATCH', `/jobs/${id}`, patch),
  )

type SearchInput = Pick<SearchProfile, 'name' | 'queries'>

/** Creates a search, or replaces an existing one if `id` is given. */
export const useSaveSearch = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: SearchInput & { id?: number }) =>
      id === undefined
        ? request<void>('POST', '/searches', input)
        : request<void>('PUT', `/searches/${id}`, input),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['searches'] })
      client.invalidateQueries({ queryKey: ['jobs'] })
    },
  })
}

export const useUpdateSearch = () =>
  useChange('searches', ({ id, ...patch }: Pick<SearchProfile, 'id' | 'is_active'>) =>
    request('PATCH', `/searches/${id}`, patch),
  )

export const useRunSearch = () =>
  useChange('searches', (id: number) => request('POST', `/searches/${id}/run`))

export const useDeleteSearch = () =>
  useChange('searches', (id: number) => request('DELETE', `/searches/${id}`))

export const useUploadResume = () =>
  useChange('resumes', (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<Resume>('POST', '/resumes', form)
  })

type ApplicationInput = Pick<JobApplication, 'resume_id' | 'message'>

export const useCreateApplication = () =>
  useChange('applications', (input: ApplicationInput & { posting_id: number }) =>
    request('POST', '/applications', input),
  )

export const useUpdateApplication = () =>
  useChange('applications', ({ id, ...input }: ApplicationInput & { id: number }) =>
    request('PATCH', `/applications/${id}`, input),
  )

export const useDeleteApplication = () =>
  useChange('applications', (id: number) => request('DELETE', `/applications/${id}`))

export const useAddEvent = () =>
  useChange('applications', ({ id, ...event }: { id: number } & Omit<ApplicationEvent, 'id'>) =>
    request('POST', `/applications/${id}/events`, event),
  )

export const useDeleteEvent = () =>
  useChange('applications', (id: number) => request('DELETE', `/events/${id}`))
