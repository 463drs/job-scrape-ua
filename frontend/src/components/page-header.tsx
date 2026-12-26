import type { ReactNode } from 'react'

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="flex min-h-16 flex-wrap items-center gap-x-6 gap-y-2 border-b px-6 py-3">
      <h1 className="text-base font-medium">{title}</h1>
      {children}
    </header>
  )
}
