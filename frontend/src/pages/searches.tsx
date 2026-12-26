import { PlayIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import {
  SOURCES,
  type SearchProfile,
  type Source,
  useCreateSearch,
  useDeleteSearch,
  useJobs,
  useRunSearch,
  useSearches,
} from '@/api'
import { Field } from '@/components/field'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { formatAge } from '@/lib/dates'

const ALL_SOURCES = Object.keys(SOURCES) as Source[]

export function SearchesPage() {
  const searches = useSearches()
  return (
    <>
      <PageHeader title="Searches" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <NewSearchForm />
        <ul className="divide-y border-t">
          {searches.data?.map((search) => (
            <SearchRow key={search.id} search={search} />
          ))}
          {searches.data?.length === 0 && (
            <li className="px-6 py-16 text-center text-sm text-muted-foreground">
              No searches yet. Add one above to start collecting openings.
            </li>
          )}
        </ul>
      </div>
    </>
  )
}

function NewSearchForm() {
  const createSearch = useCreateSearch()
  const [title, setTitle] = useState('')
  const [sources, setSources] = useState(ALL_SOURCES)

  return (
    <form
      className="flex flex-wrap items-end gap-x-6 gap-y-4 px-6 py-5"
      onSubmit={(e) => {
        e.preventDefault()
        createSearch.mutate({ title: title.trim(), sources })
        setTitle('')
      }}
    >
      <div className="w-full sm:w-72">
        <Field label="Job title to search for">
          {(id) => (
            <Input
              id={id}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Python backend junior"
            />
          )}
        </Field>
      </div>
      <div role="group" aria-label="Sites" className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {ALL_SOURCES.map((source) => (
          <label key={source} className="flex cursor-pointer items-center gap-2">
            <Checkbox
              checked={sources.includes(source)}
              onCheckedChange={(checked) =>
                setSources(ALL_SOURCES.filter((s) => (s === source ? checked : sources.includes(s))))
              }
            />
            {SOURCES[source]}
          </label>
        ))}
      </div>
      <Button type="submit" disabled={!title.trim() || sources.length === 0}>
        Add search
      </Button>
    </form>
  )
}

function runSummary({ lastRun }: SearchProfile) {
  if (!lastRun) return 'Never run'
  if (lastRun.status === 'running') return 'Collecting…'
  const when = formatAge(lastRun.startedAt)
  if (lastRun.status === 'failed') return `${when}: failed`
  return `${when}: ${lastRun.found} found, ${lastRun.added} new`
}

function SearchRow({ search }: { search: SearchProfile }) {
  const { data: jobs = [] } = useJobs()
  const runSearch = useRunSearch()
  const deleteSearch = useDeleteSearch()
  const count = jobs.filter(
    (job) => !job.hidden && job.postings.some((p) => p.searchIds.includes(search.id)),
  ).length

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-6 py-4 text-sm">
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-base font-medium">{search.title}</p>
        <p className="mt-0.5 text-muted-foreground">
          {search.sources.map((source) => SOURCES[source]).join(', ')}
        </p>
      </div>
      <p className={search.lastRun?.status === 'failed' ? 'text-destructive' : 'text-muted-foreground'}>
        {runSummary(search)}
      </p>
      <div className="flex items-center gap-1">
        <Button variant="ghost" asChild>
          <Link to={`/openings?search=${search.id}`}>View openings ({count})</Link>
        </Button>
        <Button
          variant="outline"
          disabled={search.lastRun?.status === 'running'}
          onClick={() => runSearch.mutate(search.id)}
        >
          <PlayIcon />
          Run now
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          title="Delete"
          aria-label={`Delete search ${search.title}`}
          onClick={() => deleteSearch.mutate(search.id)}
        >
          <Trash2Icon />
        </Button>
      </div>
    </li>
  )
}
