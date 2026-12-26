import { useState } from 'react'
import { useTags } from '@/api'
import { Field } from '@/components/field'
import { PageHeader } from '@/components/page-header'
import { TagBadge } from '@/components/tag-badge'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { getTheme, setTheme, type Theme } from '@/lib/theme'

export function SettingsPage() {
  const { data: tags = [] } = useTags()
  const [theme, setThemeState] = useState(getTheme)

  return (
    <>
      <PageHeader title="Settings" />
      <div className="min-h-0 flex-1 space-y-8 overflow-y-auto p-6">
        <Field label="Theme">
          {(id) => (
            <NativeSelect
              id={id}
              value={theme}
              onChange={(e) => {
                const next = e.target.value as Theme
                setTheme(next)
                setThemeState(next)
              }}
            >
              <NativeSelectOption value="system">Same as system</NativeSelectOption>
              <NativeSelectOption value="light">Light</NativeSelectOption>
              <NativeSelectOption value="dark">Dark</NativeSelectOption>
            </NativeSelect>
          )}
        </Field>
        <section>
          <h2 className="text-sm font-medium">Tags</h2>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">
            Assigned to openings automatically from the listing text.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <TagBadge key={tag.id} tag={tag} />
            ))}
          </div>
        </section>
      </div>
    </>
  )
}
