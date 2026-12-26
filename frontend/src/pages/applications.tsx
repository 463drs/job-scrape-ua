import { useState } from 'react'
import { NavLink, Route, Routes, useSearchParams } from 'react-router'
import { type JobApplication, STATUSES, useApplications, useResumes } from '@/api'
import { ApplicationCalendar } from '@/components/application-calendar'
import { ApplicationPanel } from '@/components/application-panel'
import { ApplicationStats } from '@/components/application-stats'
import { ErrorNote } from '@/components/error-note'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { formatDate } from '@/lib/dates'
import { cn } from '@/lib/utils'

const TABS = [
  { to: '/applications', label: 'List' },
  { to: '/applications/calendar', label: 'Calendar' },
  { to: '/applications/statistics', label: 'Statistics' },
]

export function ApplicationsPage() {
  const { data: applications, error } = useApplications()
  const [params, setParams] = useSearchParams()
  const open = (id: number) => setParams({ application: String(id) }, { replace: true })

  return (
    <>
      <PageHeader title="Applications">
        <nav aria-label="Application views" className="flex gap-1">
          {TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end
              className={({ isActive }) =>
                cn(
                  'rounded-lg px-3 py-1.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  isActive ? 'bg-muted font-medium' : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
      </PageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {error && (
          <div className="px-6 py-4">
            <ErrorNote error={error} />
          </div>
        )}
        {applications && (
          <Routes>
            <Route index element={<ApplicationList applications={applications} onOpen={open} />} />
            <Route path="calendar" element={<ApplicationCalendar applications={applications} onOpen={open} />} />
            <Route path="statistics" element={<ApplicationStats applications={applications} />} />
          </Routes>
        )}
      </div>
      <ApplicationPanel
        application={applications?.find((a) => String(a.id) === params.get('application'))}
        onClose={() => setParams({}, { replace: true })}
      />
    </>
  )
}

function ApplicationList(props: { applications: JobApplication[]; onOpen: (id: number) => void }) {
  const [status, setStatus] = useState('')
  const { data: resumes = [] } = useResumes()
  const visible = props.applications.filter((a) => !status || a.status === status)

  return (
    <>
      <div className="px-6 py-4">
        <NativeSelect aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <NativeSelectOption value="">All statuses</NativeSelectOption>
          {Object.entries(STATUSES).map(([value, label]) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <ul className="divide-y border-t">
        {visible.map((application) => (
          <li key={application.id} className="relative flex gap-4 px-6 py-4 hover:bg-muted/50">
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => props.onOpen(application.id)}
                className="text-left font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
              >
                {application.job_title}
              </button>
              <p className="mt-0.5 text-sm text-muted-foreground">{application.company_name}</p>
            </div>
            <p className="hidden w-40 truncate text-sm text-muted-foreground sm:block">
              {resumes.find((r) => r.id === application.resume_id)?.name}
            </p>
            <div className="flex w-28 shrink-0 flex-col items-end gap-1 text-sm">
              <Badge variant="secondary">{STATUSES[application.status]}</Badge>
              <span className="text-muted-foreground">{formatDate(application.applied_at)}</span>
            </div>
          </li>
        ))}
        {visible.length === 0 && (
          <li className="px-6 py-16 text-center text-sm text-muted-foreground">
            {status ? 'No applications with this status.' : 'No applications yet. Open a vacancy and choose “Mark as applied”.'}
          </li>
        )}
      </ul>
    </>
  )
}
