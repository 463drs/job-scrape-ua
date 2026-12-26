import { type ReactNode, useId } from 'react'
import { Label } from '@/components/ui/label'

/** A label tied to its control by a generated id. */
export function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
    </div>
  )
}
