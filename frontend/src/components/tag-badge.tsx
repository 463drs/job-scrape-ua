import type { Tag } from '@/api'
import { Badge } from '@/components/ui/badge'

/** Tags that stand out from the default grey, by tag id. */
const TAG_COLORS: Record<string, string> = {
  military: 'bg-[#4b5320] text-[#f1f3e0]',
  reservation: 'bg-[#e4ea8c] text-[#45490c] dark:bg-[#d6dc4e]/20 dark:text-[#dde36c]',
}

export function TagBadge({ tag }: { tag: Tag }) {
  return (
    <Badge variant="secondary" className={TAG_COLORS[tag.id]}>
      {tag.name}
    </Badge>
  )
}
