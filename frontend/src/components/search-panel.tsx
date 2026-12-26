import { PlusIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import {
  type Query,
  SOURCES,
  type SearchProfile,
  type Site,
  type Source,
  useSaveSearch,
  useSites,
} from '@/api'
import { ErrorNote } from '@/components/error-note'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'

const KEYWORD_HINTS: Partial<Record<Source, { placeholder: string; help: string }>> = {
  djinni: {
    placeholder: 'python (fastapi | django)',
    help: 'All words are required. Use | for “or”, brackets to group, and "quotes" for a phrase.',
  },
  dou: {
    placeholder: 'langchain',
    help: 'Plain words, also searched in descriptions. For “or”, add another query. If there is too much noise, set a category as well.',
  },
}

/** Creates a search, or edits `search` if it is given. */
export function SearchPanel(props: {
  open: boolean
  search: SearchProfile | undefined
  onClose: () => void
}) {
  const { data: sites } = useSites()
  return (
    <Sheet open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="border-b p-6 pr-14">
          <SheetTitle className="text-lg">{props.search ? 'Edit search' : 'New search'}</SheetTitle>
          <SheetDescription>
            Openings found by any of the queries are collected. A category and keywords in one query
            must both match.
          </SheetDescription>
        </SheetHeader>
        {sites && (
          <SearchForm
            key={props.search?.id ?? 'new'}
            search={props.search}
            sites={sites}
            onDone={props.onClose}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

const isFilled = (query: Query) => !!query.category || !!query.keywords?.trim()

function SearchForm(props: { search: SearchProfile | undefined; sites: Site[]; onDone: () => void }) {
  const { search, sites } = props
  const saveSearch = useSaveSearch()
  const [name, setName] = useState(search?.name ?? '')
  const [queries, setQueries] = useState<Partial<Record<Source, Query[]>>>(() =>
    Object.fromEntries(
      sites.map(({ source }) => [source, search ? (search.queries[source] ?? []) : [{}]]),
    ),
  )

  const filled = Object.fromEntries(
    Object.entries(queries)
      .map(([source, list]) => [
        source,
        list.filter(isFilled).map(({ category, keywords }) => ({
          category: category || undefined,
          keywords: keywords?.trim() || undefined,
        })),
      ])
      .filter(([, list]) => list.length > 0),
  )

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault()
        saveSearch.mutate(
          { id: search?.id, name: name.trim(), queries: filled },
          { onSuccess: props.onDone },
        )
      }}
    >
      <div className="min-h-0 flex-1 space-y-8 overflow-y-auto p-6">
        <Field label="Name">
          {(id) => (
            <Input
              id={id}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Backend"
              autoComplete="off"
            />
          )}
        </Field>
        {sites.map((site) => (
          <SiteQueries
            key={site.source}
            site={site}
            queries={queries[site.source] ?? []}
            onChange={(list) => setQueries({ ...queries, [site.source]: list })}
          />
        ))}
      </div>
      <div className="flex items-center justify-end gap-3 border-t p-6 py-4">
        <ErrorNote error={saveSearch.error} />
        <Button type="button" variant="ghost" onClick={props.onDone}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={!name.trim() || Object.keys(filled).length === 0 || saveSearch.isPending}
        >
          Save search
        </Button>
      </div>
    </form>
  )
}

function SiteQueries(props: { site: Site; queries: Query[]; onChange: (queries: Query[]) => void }) {
  const { site, queries, onChange } = props
  const siteName = SOURCES[site.source]
  const hint = KEYWORD_HINTS[site.source]
  const change = (index: number, patch: Query) =>
    onChange(queries.map((query, i) => (i === index ? { ...query, ...patch } : query)))

  return (
    <fieldset>
      <legend className="font-medium">{siteName}</legend>
      {hint && <p className="mt-1 text-muted-foreground">{hint.help}</p>}
      <ul className="mt-3 space-y-2">
        {queries.map((query, i) => (
          <li key={i} className="flex gap-2 max-sm:flex-wrap">
            <NativeSelect
              aria-label={`${siteName} category, query ${i + 1}`}
              className="w-44 shrink-0"
              value={query.category ?? ''}
              onChange={(e) => change(i, { category: e.target.value })}
            >
              <NativeSelectOption value="">Any category</NativeSelectOption>
              {Object.entries(site.categories).map(([value, label]) => (
                <NativeSelectOption key={value} value={value}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <Input
              aria-label={`${siteName} keywords, query ${i + 1}`}
              value={query.keywords ?? ''}
              onChange={(e) => change(i, { keywords: e.target.value })}
              placeholder={hint?.placeholder}
              autoComplete="off"
              spellCheck={false}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-muted-foreground"
              title="Remove query"
              aria-label={`Remove ${siteName} query ${i + 1}`}
              onClick={() => onChange(queries.filter((_, other) => other !== i))}
            >
              <XIcon />
            </Button>
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2"
        onClick={() => onChange([...queries, {}])}
      >
        <PlusIcon />
        Add {siteName} query
      </Button>
    </fieldset>
  )
}
