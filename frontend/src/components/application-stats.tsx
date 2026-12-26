import type { ReactNode } from 'react'
import { type ApplicationStatus, type JobApplication, STATUSES } from '@/api'
import { addDays, formatDate, startOfWeek, toDateInput } from '@/lib/dates'

const WEEKS = 8

export function ApplicationStats({ applications }: { applications: JobApplication[] }) {
  const total = applications.length
  const reached = (...types: ApplicationStatus[]) =>
    applications.filter((a) => a.events.some((e) => types.some((type) => type === e.kind))).length

  const thisWeek = startOfWeek(new Date())
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const start = addDays(thisWeek, (i - WEEKS + 1) * 7)
    const key = toDateInput(start)
    return {
      start,
      count: applications.filter((a) => toDateInput(startOfWeek(a.applied_at)) === key).length,
    }
  })
  const maxWeek = Math.max(1, ...weeks.map((week) => week.count))

  const statuses = Object.entries(STATUSES).map(([status, label]) => ({
    label,
    count: applications.filter((a) => a.status === status).length,
  }))
  const maxStatus = Math.max(1, ...statuses.map((status) => status.count))

  return (
    <div className="max-w-4xl space-y-10 p-6">
      <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Stat label="Applications" value={total} />
        <Stat label="Got any response" value={reached('replied', 'test_task', 'interview', 'offer', 'rejected')} total={total} />
        <Stat label="Got an interview" value={reached('interview')} total={total} />
        <Stat label="Got an offer" value={reached('offer')} total={total} />
      </dl>

      <Chart title="Applications per week">
        <ol className="flex h-48 border-b">
          {weeks.map(({ start, count }) => (
            <li
              key={start.toISOString()}
              title={`${formatDate(start)} – ${formatDate(addDays(start, 6))}: ${count}`}
              className="group flex flex-1 flex-col items-center justify-end hover:bg-muted/60"
            >
              <span className="mb-1 text-xs tabular-nums">{count || ''}</span>
              <span
                className="w-6 rounded-t-sm bg-chart-1"
                style={{ height: `${(count / maxWeek) * 80}%` }}
              />
            </li>
          ))}
        </ol>
        <div aria-hidden className="mt-1.5 flex text-center text-xs text-muted-foreground">
          {weeks.map(({ start }) => (
            <span key={start.toISOString()} className="flex-1">
              {formatDate(start)}
            </span>
          ))}
        </div>
      </Chart>

      <Chart title="Current status">
        <ul className="space-y-2.5 text-sm">
          {statuses.map(({ label, count }) => (
            <li key={label} className="flex items-center gap-3">
              <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
              <span className="flex flex-1 items-center gap-2">
                <span
                  className="h-4 rounded-r-sm bg-chart-1"
                  style={{ width: `${(count / maxStatus) * 90}%` }}
                />
                <span className="tabular-nums">{count}</span>
              </span>
            </li>
          ))}
        </ul>
      </Chart>
    </div>
  )
}

function Stat({ label, value, total }: { label: string; value: number; total?: number }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-2xl font-medium">
        {value}
        {!!total && (
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {Math.round((value / total) * 100)}%
          </span>
        )}
      </dd>
    </div>
  )
}

function Chart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-4 text-sm font-medium">{title}</h2>
      {children}
    </section>
  )
}
