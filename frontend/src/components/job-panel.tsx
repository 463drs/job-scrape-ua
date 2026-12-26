import { ExternalLinkIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { type Job, SOURCES, STATUSES, useApplications, useCreateApplication, useTags } from '@/api'
import { ApplicationFields, readApplicationFields } from '@/components/application-fields'
import { TagBadge } from '@/components/tag-badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatAge } from '@/lib/dates'

export function JobPanel({ job, onClose }: { job: Job | undefined; onClose: () => void }) {
  return (
    <Sheet open={!!job} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        {job && <JobDetails key={job.id} job={job} />}
      </SheetContent>
    </Sheet>
  )
}

function JobDetails({ job }: { job: Job }) {
  const { data: tags = [] } = useTags()
  const { data: applications = [] } = useApplications()
  const createApplication = useCreateApplication()
  const [applying, setApplying] = useState(false)
  const application = applications.find((a) => a.jobId === job.id)

  return (
    <>
      <SheetHeader className="border-b p-6 pr-14">
        <SheetTitle className="text-lg leading-snug">{job.title}</SheetTitle>
        <SheetDescription>
          {[job.company, job.location, job.salary].filter(Boolean).join(' · ')}
        </SheetDescription>
        {job.tagIds.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tags
              .filter((tag) => job.tagIds.includes(tag.id))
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
                  <span className="ml-auto text-muted-foreground">{formatAge(posting.postedAt)}</span>
                  <ExternalLinkIcon className="size-3.5 text-muted-foreground" />
                </a>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="mb-2 font-medium">Description</h3>
          <p className="leading-relaxed whitespace-pre-line">{job.description}</p>
        </section>
      </div>

      <div className="max-h-[65%] overflow-y-auto border-t p-6 py-4">
        {application ? (
          <div className="flex items-center justify-between gap-4">
            <span>Application status: {STATUSES[application.status]}</span>
            <Button variant="outline" asChild>
              <Link to={`/applications?application=${application.id}`}>Open application</Link>
            </Button>
          </div>
        ) : applying ? (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              createApplication.mutate({ jobId: job.id, ...readApplicationFields(e.currentTarget) })
            }}
          >
            <ApplicationFields />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setApplying(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createApplication.isPending}>
                Save application
              </Button>
            </div>
          </form>
        ) : (
          <Button className="w-full" size="lg" onClick={() => setApplying(true)}>
            Mark as applied
          </Button>
        )}
      </div>
    </>
  )
}
