import { Link } from 'react-router'
import { type ApplicationEvent, type JobApplication, STATUSES, useAddEvent, useUpdateApplication } from '@/api'
import { ApplicationFields, readApplicationFields } from '@/components/application-fields'
import { Field } from '@/components/field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatDate, toDateInput } from '@/lib/dates'

const EVENT_TYPES = { ...STATUSES, note: 'Note' }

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
  return (
    <>
      <SheetHeader className="border-b p-6 pr-14">
        <SheetTitle className="text-lg leading-snug">{application.jobTitle}</SheetTitle>
        <SheetDescription>{application.company}</SheetDescription>
        <div className="mt-2 flex items-center gap-3">
          <Badge>{STATUSES[application.status]}</Badge>
          <Link to={`/openings?job=${application.jobId}`} className="underline underline-offset-4">
            View opening
          </Link>
        </div>
      </SheetHeader>
      <div className="min-h-0 flex-1 space-y-8 overflow-y-auto p-6">
        <section>
          <h3 className="mb-3 font-medium">History</h3>
          <ol className="space-y-2">
            {application.events.map((event) => (
              <li key={event.id} className="flex gap-3">
                <time dateTime={event.date} className="w-14 shrink-0 text-muted-foreground tabular-nums">
                  {formatDate(event.date)}
                </time>
                <span>
                  {EVENT_TYPES[event.type]}
                  {event.text && <span className="text-muted-foreground"> — {event.text}</span>}
                </span>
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
      </div>
    </>
  )
}

function AddEventForm({ applicationId }: { applicationId: string }) {
  const addEvent = useAddEvent()
  return (
    <form
      className="mt-4 grid grid-cols-2 gap-3 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault()
        const form = e.currentTarget
        const data = new FormData(form)
        addEvent.mutate({
          id: applicationId,
          type: data.get('type') as ApplicationEvent['type'],
          // Noon local time, so the event stays on the chosen day.
          date: new Date(`${data.get('date')}T12:00`).toISOString(),
          text: String(data.get('text')).trim(),
        })
        form.reset()
      }}
    >
      <Field label="What happened">
        {(id) => (
          <NativeSelect id={id} name="type" defaultValue="replied" className="w-full">
            {Object.entries(EVENT_TYPES).map(([value, label]) => (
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
        <Input name="text" aria-label="Comment" placeholder="Comment (optional)" autoComplete="off" />
        <Button type="submit">Add to history</Button>
      </div>
    </form>
  )
}
