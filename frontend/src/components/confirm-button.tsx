import { type ReactNode, useState } from 'react'
import { Button } from '@/components/ui/button'

/** Asks for a second click before doing something that cannot be undone. */
export function ConfirmButton(props: {
  label: string
  confirmLabel: string
  children: ReactNode
  onConfirm: () => void
}) {
  const [asking, setAsking] = useState(false)
  return (
    <Button
      type="button"
      variant={asking ? 'destructive' : 'ghost'}
      className={asking ? undefined : 'text-muted-foreground'}
      aria-label={asking ? undefined : props.label}
      title={asking ? undefined : props.label}
      onBlur={() => setAsking(false)}
      onClick={() => {
        if (asking) props.onConfirm()
        setAsking(!asking)
      }}
    >
      {asking ? props.confirmLabel : props.children}
    </Button>
  )
}
