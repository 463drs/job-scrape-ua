import { BriefcaseIcon, SearchIcon, SendIcon, SettingsIcon } from 'lucide-react'
import { Navigate, NavLink, Route, Routes } from 'react-router'
import { cn } from '@/lib/utils'
import { ApplicationsPage } from '@/pages/applications'
import { OpeningsPage } from '@/pages/openings'
import { SearchesPage } from '@/pages/searches'
import { SettingsPage } from '@/pages/settings'

const NAV = [
  { to: '/openings', label: 'Openings', icon: BriefcaseIcon },
  { to: '/searches', label: 'Searches', icon: SearchIcon },
  { to: '/applications', label: 'Applications', icon: SendIcon },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
]

export default function App() {
  return (
    <div className="flex h-dvh max-md:flex-col">
      <nav className="flex shrink-0 gap-1 border-sidebar-border bg-sidebar p-3 max-md:overflow-x-auto max-md:border-b md:w-52 md:flex-col md:border-r md:pt-6">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                isActive
                  ? 'bg-foreground/8 font-medium'
                  : 'text-muted-foreground hover:bg-foreground/4 hover:text-foreground',
                to === '/settings' && 'md:mt-auto',
              )
            }
          >
            <Icon className="size-4 max-md:hidden" />
            {label}
          </NavLink>
        ))}
      </nav>
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Routes>
          <Route path="/openings" element={<OpeningsPage />} />
          <Route path="/searches" element={<SearchesPage />} />
          <Route path="/applications/*" element={<ApplicationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/openings" replace />} />
        </Routes>
      </main>
    </div>
  )
}
