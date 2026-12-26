import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useState } from 'react'
import { EVENT_KINDS, type JobApplication } from '@/api'
import { Button } from '@/components/ui/button'
import { addDays, startOfWeek, toDateInput } from '@/lib/dates'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function ApplicationCalendar(props: {
  applications: JobApplication[]
  onOpen: (id: number) => void
}) {
  const today = new Date()
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  const shift = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1))

  const events = props.applications.flatMap((application) =>
    application.events.map((event) => ({ ...event, application, day: toDateInput(event.happens_at) })),
  )
  const byDay = Object.groupBy(events, (event) => event.day)

  const first = startOfWeek(month)
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0)
  const days: Date[] = []
  for (let day = first; day <= last || days.length % 7 !== 0; day = addDays(day, 1)) days.push(day)

  return (
    <div className="p-6">
      <div className="mb-4 flex items-center gap-1">
        <h2 className="mr-3 min-w-36 font-medium">
          {month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
        </h2>
        <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeftIcon />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => shift(1)}>
          <ChevronRightIcon />
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="ml-2"
          onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
        >
          Today
        </Button>
      </div>
      <div className="overflow-x-auto">
        <div className="min-w-3xl overflow-hidden rounded-lg border">
          <div className="grid grid-cols-7 border-b text-xs text-muted-foreground">
            {WEEKDAYS.map((weekday) => (
              <div key={weekday} className="px-2 py-1.5">
                {weekday}
              </div>
            ))}
          </div>
          {/* 1px gaps over a border-coloured background draw the grid lines. */}
          <ol className="grid grid-cols-7 gap-px bg-border">
            {days.map((day) => {
              const key = toDateInput(day)
              const isToday = key === toDateInput(today)
              return (
                <li key={key} className="min-h-24 min-w-0 space-y-1 bg-background p-1.5">
                  <time
                    dateTime={key}
                    aria-current={isToday ? 'date' : undefined}
                    className={cn(
                      'flex size-6 items-center justify-center rounded-full text-xs tabular-nums',
                      day.getMonth() !== month.getMonth() && 'text-muted-foreground/60',
                      isToday && 'bg-primary font-medium text-primary-foreground',
                    )}
                  >
                    {day.getDate()}
                  </time>
                  {byDay[key]?.map((event) => {
                    const label = EVENT_KINDS[event.kind]
                    return (
                      <button
                        key={event.id}
                        type="button"
                        title={[`${label}: ${event.application.job_title}`, event.application.company_name, event.note]
                          .filter(Boolean)
                          .join('\n')}
                        onClick={() => props.onOpen(event.application.id)}
                        className={cn(
                          'block w-full rounded-md px-1.5 py-1 text-left text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                          event.kind === 'interview'
                            ? 'bg-primary text-primary-foreground hover:bg-primary/80'
                            : 'bg-muted hover:bg-foreground/10',
                        )}
                      >
                        <span className="block font-medium">{label}</span>
                        <span className="block truncate">{event.application.company_name ?? event.application.job_title}</span>
                      </button>
                    )
                  })}
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </div>
  )
}
