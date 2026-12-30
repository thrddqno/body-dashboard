import { useQuery } from '@tanstack/react-query'
import { isApp } from '../../api/client'
import { queries } from '../../api/queries'
import { ErrorState, Loading, Panel, TextLink } from '../../components/shared'
import { Badge } from '../../components/ui'
import { shortTimestamp } from '../../utils/format'
import { AnalysisMarkdown } from '../analysis/AnalysisMarkdown'

/** The list numbers the advice itself. Bold around a numbered title stays. */
const withoutNumber = (text: string) =>
  text.replace(/^\s*(?:\*\*|__)\d+[.)](?:\*\*|__)\s+/, '').replace(/^(\s*(?:\*\*|__)?)(?:\d+[.)]\s+)/, '$1')

/** The advice of the last weekly analysis, with its age. */
export function NextUp() {
  const analysis = useQuery(queries.analysis())
  const result = analysis.data
  return (
    <Panel
      title="Next up"
      className="ai-panel"
      action={<Badge tone="accent">AI</Badge>}
      subtitle={
        result && (
          <>
            From <time dateTime={result.generatedAt}>{shortTimestamp(result.generatedAt)}</time>
            {result.freshness.previousWeek && ' · From a previous week'}
            {result.freshness.updatedSinceGenerated && ' · Records changed since'}
          </>
        )
      }
    >
      {analysis.isPending ? (
        <Loading compact label="Loading next up" />
      ) : analysis.isError ? (
        <ErrorState error={analysis.error} retry={() => void analysis.refetch()} />
      ) : result?.recommendations.length ? (
        <ol className="next-up-list">
          {result.recommendations.map((text, index) => (
            <li key={index}>
              <AnalysisMarkdown>{withoutNumber(text)}</AnalysisMarkdown>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">
          {result ? 'The last weekly analysis has no advice.' : 'No weekly analysis has been generated yet.'}
        </p>
      )}
      {(result || !isApp) && (
        <TextLink to="/progress/analysis">
          {result ? 'Read full weekly analysis' : 'Generate a weekly analysis'}
        </TextLink>
      )}
    </Panel>
  )
}

/** What the advice is based on. Only wide screens have room for it. */
export function AnalysisSummary() {
  const result = useQuery(queries.analysis()).data
  if (!result?.summary && !result?.interpretation.length) return null
  return (
    <Panel title="Summary" className="ai-panel analysis-prose next-up-basis" action={<Badge tone="accent">AI</Badge>}>
      {result.summary && <AnalysisMarkdown>{result.summary}</AnalysisMarkdown>}
      {result.interpretation.length > 0 && (
        <section className="analysis-section">
          <h3>Interpretation</h3>
          <ul className="prose-list">
            {result.interpretation.map((text, index) => (
              <li key={index}>
                <AnalysisMarkdown>{text}</AnalysisMarkdown>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Panel>
  )
}
