import Markdown from 'react-markdown'

/** Basic AI prose only: no embedded HTML, remote images, or clickable links. */
export function AnalysisMarkdown({ children }: { children: string }) {
  return (
    <Markdown
      skipHtml
      allowedElements={['p', 'em', 'strong', 'ul', 'ol', 'li', 'br', 'code', 'blockquote']}
      unwrapDisallowed
    >
      {children}
    </Markdown>
  )
}
