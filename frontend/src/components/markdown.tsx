import ReactMarkdown from 'react-markdown'

/** Vacancy text. Raw HTML inside it is not rendered. */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="space-y-3 leading-relaxed break-words [&_a]:underline [&_a]:underline-offset-4 [&_h1]:font-medium [&_h2]:font-medium [&_h3]:font-medium [&_h4]:font-medium [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-medium [&_ul]:list-disc [&_ul]:pl-5">
      <ReactMarkdown
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
