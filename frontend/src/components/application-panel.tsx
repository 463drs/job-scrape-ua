import { XIcon } from 'lucide-react'
import { Link } from 'react-router'
import {
  EVENT_KINDS,
  type EventKind,
  type JobApplication,
  SOURCES,
  STATUSES,
  useAddEvent,
  useDeleteApplication,
  useDeleteEvent,
  useUpdateApplication,
} from '@/api'
import { ApplicationFields, readApplicationFields } from '@/components/application-fields'
import { ConfirmButton } from '@/components/confirm-button'
import { ErrorNote } from '@/components/error-note'
import { Field } from '@/components/field'
import { Markdown } from '@/components/markdown'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatDate, toDateInput } from '@/lib/dates'

export function ApplicationPanel(props: { application: JobApplication | undefined; onClose: () => void }) {
  const { application } = props
  return (
    <Sheet open={!!application} onOpenChange={(open) => !open && props.onClose()}>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        {application && <ApplicationDetails key={application.id} application={application} />}
      </SheetContent>
    </Sheet>
  )
}

function ApplicationDetails({ application }: { application: JobApplication }) {
  const updateApplication = useUpdateApplication()
  const deleteApplication = useDeleteApplication()
  const deleteEvent = useDeleteEvent()
  // By day only: events of one day stay in the order they were added.
  const history = application.events.toSorted((a, b) =>
    toDateInput(a.happens_at).localeCompare(toDateInput(b.happens_at)),
  )

  return (
    <>
      <SheetHeader className="border-b p-6 pr-14">
        <SheetTitle className="text-lg leading-snug">{application.job_title}</SheetTitle>
        <SheetDescription>
          {[application.company_name, SOURCES[application.source]].filter(Boolean).join(' · ')}
        </SheetDescription>
        <div className="mt-2 flex items-center gap-3">
          <Badge>{STATUSES[application.status]}</Badge>
          <Link to={`/openings?job=${application.job_id}`} className="underline underline-offset-4">
            View opening
          </Link>
        </div>
      </SheetHeader>
      <div className="min-h-0 flex-1 space-y-8 overflow-y-auto p-6">
        <section>
          <h3 className="mb-3 font-medium">History</h3>
          <ol className="space-y-2">
            {history.map((event) => (
              <li key={event.id} className="flex items-start gap-3">
                <time dateTime={event.happens_at} className="w-14 shrink-0 text-muted-foreground tabular-nums">
                  {formatDate(event.happens_at)}
                </time>
                <span className="min-w-0 flex-1">
                  {EVENT_KINDS[event.kind]}
                  {event.note && <span className="text-muted-foreground">: {event.note}</span>}
                </span>
                {event.kind !== 'applied' && (
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="text-muted-foreground"
                    title="Remove from history"
                    aria-label={`Remove ${EVENT_KINDS[event.kind]} from history`}
                    onClick={() => deleteEvent.mutate(event.id)}
                  >
                    <XIcon />
                  </Button>
                )}
              </li>
            ))}
          </ol>
          <AddEventForm applicationId={application.id} />
        </section>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            updateApplication.mutate({ id: application.id, ...readApplicationFields(e.currentTarget) })
          }}
        >
          <h3 className="font-medium">Details</h3>
          <ApplicationFields defaults={application} />
          <ErrorNote error={updateApplication.error} />
          <div className="flex items-center justify-end gap-3">
            {updateApplication.isSuccess && (
              <span role="status" className="text-muted-foreground">
                Saved
              </span>
            )}
            <Button type="submit" variant="outline">
              Save details
            </Button>
          </div>
        </form>
        <details>
          <summary className="cursor-pointer font-medium">Vacancy text when you applied</summary>
          <div className="mt-3">
            <Markdown>{application.description_snapshot}</Markdown>
          </div>
        </details>
        <ConfirmButton
          label="Delete application"
          confirmLabel="Delete it with its history?"
          onConfirm={() => deleteApplication.mutate(application.id)}
        >
          Delete application
        </ConfirmButton>
      </div>
    </>
  )
}

function AddEventForm({ applicationId }: { applicationId: number }) {
  const addEvent = useAddEvent()
  return (
    <form
      className="mt-4 grid grid-cols-2 gap-3 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault()
        const form = e.currentTarget
        const data = new FormData(form)
        addEvent.mutate(
          {
            id: applicationId,
            kind: data.get('kind') as EventKind,
            // Noon local time, so the event stays on the chosen day.
            happens_at: new Date(`${data.get('date')}T12:00`).toISOString(),
            note: String(data.get('note')).trim() || null,
          },
          { onSuccess: () => form.reset() },
        )
      }}
    >
      <Field label="What happened">
        {(id) => (
          <NativeSelect id={id} name="kind" defaultValue="replied" className="w-full">
            {Object.entries(EVENT_KINDS)
              .filter(([value]) => value !== 'applied')
              .map(([value, label]) => (
                <NativeSelectOption key={value} value={value}>
                  {label}
                </NativeSelectOption>
              ))}
          </NativeSelect>
        )}
      </Field>
      <Field label="Date">
        {(id) => <Input id={id} name="date" type="date" required defaultValue={toDateInput(new Date())} />}
      </Field>
      <div className="col-span-2 flex gap-3">
        <Input name="note" aria-label="Comment" placeholder="Comment (optional)" autoComplete="off" />
        <Button type="submit" disabled={addEvent.isPending}>
          Add to history
        </Button>
      </div>
      <ErrorNote error={addEvent.error} />
    </form>
  )
}
