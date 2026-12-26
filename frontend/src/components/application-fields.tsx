import { useState } from 'react'
import { type JobApplication, useResumes, useUploadResume } from '@/api'
import { ErrorNote } from '@/components/error-note'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'

type Values = Pick<JobApplication, 'resume_id' | 'message'>

/** Resume and message inputs; the parent reads them on submit with readApplicationFields. */
export function ApplicationFields({ defaults }: { defaults?: Values }) {
  const { data: resumes = [] } = useResumes()
  const upload = useUploadResume()
  const [resumeId, setResumeId] = useState(String(defaults?.resume_id ?? ''))

  return (
    <>
      <Field label="Resume">
        {(id) => (
          <div className="flex flex-wrap items-center gap-2">
            <NativeSelect
              id={id}
              name="resume_id"
              className="min-w-0 flex-1"
              value={resumeId}
              onChange={(e) => setResumeId(e.target.value)}
            >
              <NativeSelectOption value="">Not specified</NativeSelectOption>
              {resumes.map((resume) => (
                <NativeSelectOption key={resume.id} value={resume.id}>
                  {resume.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {resumeId && (
              <Button variant="ghost" asChild>
                <a href={`/api/resumes/${resumeId}/file`}>Download</a>
              </Button>
            )}
            <Button variant="outline" asChild>
              <label className="cursor-pointer focus-within:ring-3 focus-within:ring-ring/50">
                {upload.isPending ? 'Uploading…' : 'Upload new'}
                <input
                  type="file"
                  className="sr-only"
                  accept=".pdf,.doc,.docx,.odt,.rtf,.txt,.md"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) upload.mutate(file, { onSuccess: (r) => setResumeId(String(r.id)) })
                  }}
                />
              </label>
            </Button>
          </div>
        )}
      </Field>
      <ErrorNote error={upload.error} />
      <Field label="Message">
        {(id) => (
          <Textarea id={id} name="message" rows={4} defaultValue={defaults?.message ?? ''} />
        )}
      </Field>
    </>
  )
}

export function readApplicationFields(form: HTMLFormElement): Values {
  const data = new FormData(form)
  return {
    resume_id: Number(data.get('resume_id')) || null,
    message: String(data.get('message')).trim() || null,
  }
}
