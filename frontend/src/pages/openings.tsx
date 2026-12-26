import { EyeOffIcon, PlusIcon, SearchIcon, StarIcon, Undo2Icon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  type Job,
  type JobState,
  SOURCES,
  STATUSES,
  type Source,
  type Tag,
  useApplications,
  useJobs,
  useSearches,
  useSites,
  useTags,
  useUpdateJob,
  WORK_FORMATS,
} from '@/api'
import { ErrorNote } from '@/components/error-note'
import { JobPanel } from '@/components/job-panel'
import { TagBadge } from '@/components/tag-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { daysSince, formatAge } from '@/lib/dates'
import { formatPlace, formatSalary } from '@/lib/format'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 100

const VIEWS = { all: 'All', saved: 'Saved', hidden: 'Hidden' }

function isInView(job: Job, view: string) {
  if (view === 'saved' || view === 'hidden') return job.state === view
  return job.state !== 'hidden' && !job.is_closed
}

/** One selectable filter. `param` is the URL parameter it is stored in. */
type Filter = { param: string; value: string; label: string; group: string }

const POSTED: Filter[] = [
  { param: 'posted', value: '1', label: 'Last 24 hours', group: 'Posted' },
  { param: 'posted', value: '7', label: 'Last 7 days', group: 'Posted' },
  { param: 'posted', value: '30', label: 'Last 30 days', group: 'Posted' },
]

/** Options within one group are alternatives (OR); different groups combine (AND). */
function matches(job: Job, active: Filter[]) {
  const groups = Object.values(Object.groupBy(active, (f) => f.group))
  return groups.every((filters) =>
    filters!.some(({ param, value }) => {
      switch (param) {
        case 'tag':
          return job.tag_ids.includes(value)
        case 'source':
          return job.postings.some((p) => p.source === value)
        case 'search':
          return job.search_ids.includes(Number(value))
        case 'format':
          return job.work_format === value
        default:
          return daysSince(job.published_at) <= Number(value)
      }
    }),
  )
}

export function OpeningsPage() {
  const [params, setParams] = useSearchParams()
  const jobs = useJobs()
  const { data: tags = [] } = useTags()
  const { data: searches = [] } = useSearches()
  const { data: sites = [] } = useSites()
  const { data: applications = [] } = useApplications()

  const query = params.get('q') ?? ''
  const view = params.get('view') ?? 'all'
  const [limit, setLimit] = useState(PAGE_SIZE)

  const filters: Filter[] = [
    // Tags in "Other" are unrelated to each other, so each one is its own group.
    ...tags.map((t) => ({
      param: 'tag',
      value: t.id,
      label: t.name,
      group: t.group === 'Other' ? t.name : t.group,
    })),
    ...Object.entries(WORK_FORMATS).map(([value, label]) => ({
      param: 'format',
      value,
      label,
      group: 'Work format',
    })),
    ...sites.map(({ source }) => ({
      param: 'source',
      value: source,
      label: SOURCES[source],
      group: 'Site',
    })),
    ...searches.map((s) => ({
      param: 'search',
      value: String(s.id),
      label: s.name,
      group: 'Found by search',
    })),
    ...POSTED,
  ]
  const active = filters.filter((f) => params.has(f.param, f.value))

  const update = (change: (params: URLSearchParams) => void) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        change(next)
        return next
      },
      { replace: true },
    )

  const toggle = ({ param, value }: Filter) =>
    update((p) => (p.has(param, value) ? p.delete(param, value) : p.append(param, value)))

  const setParam = (name: string, value: string | null) =>
    update((p) => (value ? p.set(name, value) : p.delete(name)))

  const visible = (jobs.data ?? []).filter(
    (job) =>
      isInView(job, view) &&
      job.title.toLowerCase().includes(query.trim().toLowerCase()) &&
      matches(job, active),
  )

  return (
    <>
      <header className="flex flex-wrap items-center gap-2 border-b px-6 py-4">
        <div className="relative mr-2 w-full sm:w-64">
          <SearchIcon className="absolute top-2 left-2.5 size-4 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search by title"
            placeholder="Search by title"
            className="pl-8"
            value={query}
            onChange={(e) => setParam('q', e.target.value)}
          />
        </div>
        {active.map((filter) => (
          <Button
            key={`${filter.param}-${filter.value}`}
            variant="secondary"
            size="sm"
            className="rounded-full"
            aria-label={`Remove filter ${filter.label}`}
            onClick={() => toggle(filter)}
          >
            {filter.label}
            <XIcon />
          </Button>
        ))}
        <FilterPicker filters={filters} active={active} onToggle={toggle} />
        <div className="ml-auto flex items-center gap-3 text-sm text-muted-foreground">
          <div role="group" aria-label="Show" className="flex">
            {Object.entries(VIEWS).map(([value, label]) => (
              <Button
                key={value}
                variant={view === value ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={view === value}
                onClick={() => setParam('view', value === 'all' ? null : value)}
              >
                {label}
              </Button>
            ))}
          </div>
          <span className="tabular-nums">
            {visible.length} {visible.length === 1 ? 'opening' : 'openings'}
          </span>
        </div>
      </header>

      <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
        {jobs.error && (
          <li className="px-6 py-4">
            <ErrorNote error={jobs.error} />
          </li>
        )}
        {visible.slice(0, limit).map((job) => (
          <JobRow
            key={job.id}
            job={job}
            tags={tags}
            status={applications.find((a) => a.job_id === job.id)?.status}
            onOpen={() => setParam('job', String(job.id))}
          />
        ))}
        {visible.length > limit && (
          <li className="px-6 py-4 text-center">
            <Button variant="outline" onClick={() => setLimit(limit + PAGE_SIZE)}>
              Show more
            </Button>
          </li>
        )}
        {jobs.isSuccess && visible.length === 0 && (
          <li className="px-6 py-16 text-center text-sm text-muted-foreground">
            {jobs.data.length === 0 ? (
              <>
                Nothing collected yet.{' '}
                <Link to="/searches" className="text-foreground underline underline-offset-4">
                  Add a search
                </Link>{' '}
                to start.
              </>
            ) : view !== 'all' && !query && active.length === 0 ? (
              `No ${view} openings.`
            ) : (
              'No openings match. Remove a filter or change the title search.'
            )}
          </li>
        )}
      </ul>

      <JobPanel job={jobs.data?.find((job) => String(job.id) === params.get('job'))} onClose={() => setParam('job', null)} />
    </>
  )
}

function FilterPicker(props: { filters: Filter[]; active: Filter[]; onToggle: (filter: Filter) => void }) {
  const groups = Object.entries(Object.groupBy(props.filters, (f) => f.group))
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="rounded-full">
          <PlusIcon />
          Tags and filters
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-(--radix-popover-content-available-height) w-64 gap-0 overflow-y-auto p-2">
        {groups.map(([group, filters]) => (
          <fieldset key={group} className="py-1">
            {/* A group of one would only repeat its own name. */}
            {filters!.length > 1 && (
              <legend className="px-2 py-1 text-xs text-muted-foreground">{group}</legend>
            )}
            {filters!.map((filter) => (
              <label
                key={filter.value}
                className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
              >
                <Checkbox
                  checked={props.active.includes(filter)}
                  onCheckedChange={() => props.onToggle(filter)}
                />
                {filter.label}
              </label>
            ))}
          </fieldset>
        ))}
      </PopoverContent>
    </Popover>
  )
}

function JobRow(props: {
  job: Job
  tags: Tag[]
  status: keyof typeof STATUSES | undefined
  onOpen: () => void
}) {
  const { job, status } = props
  const updateJob = useUpdateJob()
  const toggle = (state: JobState) =>
    updateJob.mutate({ id: job.id, state: job.state === state ? 'new' : state })
  const sources = [...new Set(job.postings.map((p): Source => p.source))]

  return (
    <li className="relative flex gap-4 px-6 py-4 hover:bg-muted/50">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {!job.is_seen && (
            <span role="img" aria-label="Not opened yet" className="size-2 rounded-full bg-chart-1" />
          )}
          {/* The ::after makes the whole row clickable while keeping one real button. */}
          <button
            type="button"
            onClick={props.onOpen}
            className="text-left font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
          >
            {job.title}
          </button>
          {status && <Badge>{STATUSES[status]}</Badge>}
          {job.is_closed && <Badge variant="outline">Closed</Badge>}
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {[job.company_name, formatPlace(job)].filter(Boolean).join(' · ')}
        </p>
        {job.tag_ids.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {props.tags
              .filter((tag) => job.tag_ids.includes(tag.id))
              .map((tag) => (
                <TagBadge key={tag.id} tag={tag} />
              ))}
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5 text-right text-sm max-sm:max-w-32">
        <span className="font-medium tabular-nums">{job.salary && formatSalary(job.salary)}</span>
        <span className="text-muted-foreground">{formatAge(job.published_at)}</span>
        <span className="mt-auto text-xs text-muted-foreground">
          {sources.map((source) => SOURCES[source]).join(', ')}
        </span>
      </div>
      <div className="relative z-10 flex flex-col gap-1 text-muted-foreground">
        <Button
          variant="ghost"
          size="icon-sm"
          title={job.state === 'saved' ? 'Remove from saved' : 'Save'}
          aria-label={`Save ${job.title}`}
          aria-pressed={job.state === 'saved'}
          onClick={() => toggle('saved')}
        >
          <StarIcon className={cn(job.state === 'saved' && 'fill-current text-foreground')} />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title={job.state === 'hidden' ? 'Restore' : 'Hide'}
          aria-label={`${job.state === 'hidden' ? 'Restore' : 'Hide'} ${job.title}`}
          onClick={() => toggle('hidden')}
        >
          {job.state === 'hidden' ? <Undo2Icon /> : <EyeOffIcon />}
        </Button>
      </div>
    </li>
  )
}
