import { type JobApplication, useApplications } from '@/api'
import { Field } from '@/components/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

type Values = Pick<JobApplication, 'resume' | 'message' | 'notes'>

/** Uncontrolled inputs; read them on submit with readApplicationFields. */
export function ApplicationFields({ defaults }: { defaults?: Values }) {
  const { data: applications = [] } = useApplications()
  const resumes = [...new Set(applications.map((a) => a.resume).filter(Boolean))]

  return (
    <>
      <Field label="Resume version">
        {(id) => (
          <>
            <Input
              id={id}
              name="resume"
              list={`${id}-list`}
              defaultValue={defaults?.resume}
              placeholder="backend-v3.pdf"
              autoComplete="off"
            />
            <datalist id={`${id}-list`}>
              {resumes.map((resume) => (
                <option key={resume} value={resume} />
              ))}
            </datalist>
          </>
        )}
      </Field>
      <Field label="Message">
        {(id) => <Textarea id={id} name="message" rows={4} defaultValue={defaults?.message} />}
      </Field>
      <Field label="Notes">
        {(id) => <Textarea id={id} name="notes" rows={2} defaultValue={defaults?.notes} />}
      </Field>
    </>
  )
}

export function readApplicationFields(form: HTMLFormElement): Values {
  const data = new FormData(form)
  const text = (name: string) => String(data.get(name) ?? '').trim()
  return { resume: text('resume'), message: text('message'), notes: text('notes') }
}
