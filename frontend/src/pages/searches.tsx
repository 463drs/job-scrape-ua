import { PauseIcon, PencilIcon, PlayIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import {
  type Query,
  SOURCES,
  type SearchProfile,
  type SearchRun,
  type Source,
  useDeleteSearch,
  useJobs,
  useRunSearch,
  useSearches,
  useSites,
  useUpdateSearch,
} from '@/api'
import { ConfirmButton } from '@/components/confirm-button'
import { ErrorNote } from '@/components/error-note'
import { PageHeader } from '@/components/page-header'
import { SearchPanel } from '@/components/search-panel'
import { Button } from '@/components/ui/button'
import { formatAge } from '@/lib/dates'
import { cn } from '@/lib/utils'

export function SearchesPage() {
  const searches = useSearches()
  const [panel, setPanel] = useState<{ open: boolean; search?: SearchProfile }>({ open: false })

  return (
    <>
      <PageHeader title="Searches">
        <Button className="ml-auto" onClick={() => setPanel({ open: true })}>
          <PlusIcon />
          New search
        </Button>
      </PageHeader>
      <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
        {searches.error && (
          <li className="px-6 py-4">
            <ErrorNote error={searches.error} />
          </li>
        )}
        {searches.data?.map((search) => (
          <SearchRow
            key={search.id}
            search={search}
            onEdit={() => setPanel({ open: true, search })}
          />
        ))}
        {searches.data?.length === 0 && (
          <li className="px-6 py-16 text-center text-sm text-muted-foreground">
            No searches yet. Add one to start collecting openings.
          </li>
        )}
      </ul>
      <SearchPanel
        open={panel.open}
        search={panel.search}
        // Keep the search while the panel slides out.
        onClose={() => setPanel({ ...panel, open: false })}
      />
    </>
  )
}

const isSame = (a: Query, b: Query) =>
  (a.category ?? '') === (b.category ?? '') && (a.keywords ?? '') === (b.keywords ?? '')

function runResult({ status, found, added, created_at }: SearchRun) {
  if (status === 'queued') return 'waiting'
  if (status === 'running') return `collecting, ${found} so far`
  if (status === 'failed') return `failed ${formatAge(created_at).toLowerCase()}`
  return `${found} found, ${added} new, ${formatAge(created_at).toLowerCase()}`
}

function SearchRow({ search, onEdit }: { search: SearchProfile; onEdit: () => void }) {
  const { data: jobs = [] } = useJobs()
  const { data: sites = [] } = useSites()
  const runSearch = useRunSearch()
  const updateSearch = useUpdateSearch()
  const deleteSearch = useDeleteSearch()
  const isBusy = search.runs.some((r) => r.status === 'queued' || r.status === 'running')
  const count = jobs.filter(
    (job) => job.state !== 'hidden' && !job.is_closed && job.search_ids.includes(search.id),
  ).length

  const describe = (source: Source, { category, keywords }: Query) => {
    const categories = sites.find((site) => site.source === source)?.categories
    return [category && (categories?.[category] ?? category), keywords].filter(Boolean).join(' + ')
  }

  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-3 px-6 py-4 text-sm">
      <div className="min-w-0 flex-1 basis-80">
        <h2 className="text-base font-medium">{search.name}</h2>
        <p className="text-muted-foreground">
          {search.is_active ? `Runs every ${search.interval_hours} hours` : 'Paused'}
        </p>
        <dl className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-[4rem_1fr]">
          {(Object.entries(search.queries) as [Source, Query[]][]).map(([source, queries]) => (
            <div key={source} className="contents">
              <dt className="text-muted-foreground">{SOURCES[source]}</dt>
              <dd className="space-y-1">
                {queries.map((query) => {
                  const run = search.runs.find((r) => r.source === source && isSame(r.query, query))
                  const label = describe(source, query)
                  return (
                    <div key={label}>
                      <p className="break-words">
                        {label}
                        <span
                          className={cn(
                            'ml-3 text-muted-foreground',
                            run?.status === 'failed' && 'text-destructive',
                          )}
                        >
                          {run ? runResult(run) : 'not run yet'}
                        </span>
                      </p>
                      {run?.error && (
                        <p className="text-xs break-words text-muted-foreground">{run.error}</p>
                      )}
                    </div>
                  )
                })}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" asChild>
          <Link to={`/openings?search=${search.id}`}>View openings ({count})</Link>
        </Button>
        <Button variant="outline" disabled={isBusy} onClick={() => runSearch.mutate(search.id)}>
          <PlayIcon />
          Run now
        </Button>
        <Button variant="ghost" onClick={onEdit}>
          <PencilIcon />
          Edit
        </Button>
        <Button
          variant="ghost"
          onClick={() => updateSearch.mutate({ id: search.id, is_active: !search.is_active })}
        >
          <PauseIcon />
          {search.is_active ? 'Pause' : 'Resume'}
        </Button>
        <ConfirmButton
          label={`Delete search ${search.name}`}
          confirmLabel="Delete search?"
          onConfirm={() => deleteSearch.mutate(search.id)}
        >
          <Trash2Icon />
        </ConfirmButton>
      </div>
    </li>
  )
}
