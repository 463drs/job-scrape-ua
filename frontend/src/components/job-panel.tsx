import { ExternalLinkIcon, StarIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  type Job,
  SOURCES,
  STATUSES,
  useApplications,
  useCreateApplication,
  useJob,
  useTags,
  useUpdateJob,
} from '@/api'
import { ApplicationFields, readApplicationFields } from '@/components/application-fields'
import { ErrorNote } from '@/components/error-note'
import { Field } from '@/components/field'
import { Markdown } from '@/components/markdown'
import { TagBadge } from '@/components/tag-badge'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatAge } from '@/lib/dates'
import { formatPlace, formatSalary } from '@/lib/format'

export function JobPanel({ job, onClose }: { job: Job | undefined; onClose: () => void }) {
  return (
    <Sheet open={!!job} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        {job && <JobPanelContent key={job.id} job={job} />}
      </SheetContent>
    </Sheet>
  )
}

function JobPanelContent({ job }: { job: Job }) {
  const { data: tags = [] } = useTags()
  const { data: applications = [] } = useApplications()
  const details = useJob(job.id)
  const { mutate: updateJob } = useUpdateJob()
  const [applying, setApplying] = useState(false)
  const application = applications.find((a) => a.job_id === job.id)
  const isSaved = job.state === 'saved'

  useEffect(() => {
    if (!job.is_seen) updateJob({ id: job.id, is_seen: true })
  }, [job.id, job.is_seen, updateJob])

  return (
    <>
      <SheetHeader className="border-b p-6 pr-14">
        <SheetTitle className="text-lg leading-snug">{job.title}</SheetTitle>
        <SheetDescription>
          {[job.company_name, formatPlace(job), job.salary && formatSalary(job.salary)]
            .filter(Boolean)
            .join(' · ')}
        </SheetDescription>
        {job.countries.length > 0 && (
          <p className="text-muted-foreground">Candidates from: {job.countries.join(', ')}</p>
        )}
        {job.tag_ids.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tags
              .filter((tag) => job.tag_ids.includes(tag.id))
              .map((tag) => (
                <TagBadge key={tag.id} tag={tag} />
              ))}
          </div>
        )}
      </SheetHeader>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">
        <section>
          <h3 className="mb-2 font-medium">Listed on</h3>
          <ul className="divide-y rounded-lg border">
            {job.postings.map((posting) => (
              <li key={posting.id}>
                <a
                  href={posting.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 px-3 py-2 hover:bg-muted"
                >
                  {SOURCES[posting.source]}
                  <span className="ml-auto text-muted-foreground">
                    {posting.closed_at
                      ? 'Closed'
                      : posting.published_at && formatAge(posting.published_at)}
                  </span>
                  <ExternalLinkIcon className="size-3.5 text-muted-foreground" />
                </a>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="mb-2 font-medium">Description</h3>
          <ErrorNote error={details.error} />
          {details.data && <Markdown>{details.data.description}</Markdown>}
        </section>
      </div>

      <div className="max-h-[65%] overflow-y-auto border-t p-6 py-4">
        {applying && !application ? (
          <ApplyForm job={job} onCancel={() => setApplying(false)} />
        ) : (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="lg"
              aria-pressed={isSaved}
              onClick={() => updateJob({ id: job.id, state: isSaved ? 'new' : 'saved' })}
            >
              <StarIcon className={isSaved ? 'fill-current' : undefined} />
              {isSaved ? 'Saved' : 'Save'}
            </Button>
            {application ? (
              <Button className="flex-1" size="lg" variant="secondary" asChild>
                <Link to={`/applications?application=${application.id}`}>
                  {STATUSES[application.status]}: open application
                </Link>
              </Button>
            ) : (
              <Button className="flex-1" size="lg" onClick={() => setApplying(true)}>
                Mark as applied
              </Button>
            )}
          </div>
        )}
      </div>
    </>
  )
}

function ApplyForm({ job, onCancel }: { job: Job; onCancel: () => void }) {
  const createApplication = useCreateApplication()
  const [postingId, setPostingId] = useState(job.postings[0].id)

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        createApplication.mutate({ posting_id: postingId, ...readApplicationFields(e.currentTarget) })
      }}
    >
      {job.postings.length > 1 && (
        <Field label="Applied on">
          {(id) => (
            <NativeSelect id={id} value={postingId} onChange={(e) => setPostingId(Number(e.target.value))}>
              {job.postings.map((posting) => (
                <NativeSelectOption key={posting.id} value={posting.id}>
                  {SOURCES[posting.source]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </Field>
      )}
      <ApplicationFields />
      <ErrorNote error={createApplication.error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={createApplication.isPending}>
          Save application
        </Button>
      </div>
    </form>
  )
}
