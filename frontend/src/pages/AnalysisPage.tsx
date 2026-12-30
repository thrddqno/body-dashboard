import { useQuery } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'
import { isApp } from '../api/client'
import { queries } from '../api/queries'
import { progressTabs } from '../app/navigation'
import { Empty, ErrorState, Loading, PageHeader, Panel } from '../components/shared'
import { Badge, Button } from '../components/ui'
import { AnalysisMarkdown } from '../features/analysis/AnalysisMarkdown'
import { useGenerateAnalysis } from '../hooks/useGenerateAnalysis'
import { timestamp } from '../utils/format'

const analysisSections = [
  ['Interpretation', 'interpretation'],
  ['Strengths', 'strengths'],
  ['Concerns', 'concerns'],
  ['Recommendations', 'recommendations'],
] as const

export function AnalysisPage() {
  const analysis = useQuery(queries.analysis())
  const generation = useGenerateAnalysis()
  const result = analysis.data
  return (
    <>
      <PageHeader
        title="Progress"
        tabs={progressTabs}
        description={result && <time dateTime={result.generatedAt}>Generated {timestamp(result.generatedAt)}</time>}
        action={
          !isApp && (
            <Button variant="primary" onClick={generation.generate} disabled={generation.isPending}>
              <Sparkles size={16} aria-hidden="true" />
              {generation.isPending ? 'Generating…' : 'Generate weekly analysis'}
            </Button>
          )
        }
      />
      {analysis.isPending ? (
        <Loading label="Loading analysis" />
      ) : analysis.isError ? (
        <ErrorState error={analysis.error} retry={() => void analysis.refetch()} />
      ) : result ? (
        <div className="analysis-grid">
          <Panel title="Recorded facts" subtitle="Snapshot at generation" className="analysis-facts">
            {result.knownFacts.length ? (
              <ul className="facts-list">
                {result.knownFacts.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            ) : (
              <Empty message="The snapshot contains no recorded facts." />
            )}
            {result.dataGaps.length > 0 && (
              <section className="analysis-section">
                <h3>Data gaps</h3>
                <ul className="prose-list">
                  {result.dataGaps.map((gap, index) => (
                    <li key={`${gap.code}-${index}`}>{gap.message}</li>
                  ))}
                </ul>
              </section>
            )}
          </Panel>
          <Panel
            title="AI observations"
            action={
              <Badge tone="accent">
                <Sparkles size={13} />
                AI
              </Badge>
            }
            className="ai-panel analysis-prose"
          >
            {result.summary && (
              <section className="analysis-section">
                <h3>Summary</h3>
                <AnalysisMarkdown>{result.summary}</AnalysisMarkdown>
              </section>
            )}
            {analysisSections.map(
              ([title, field]) =>
                result[field].length > 0 && (
                  <section key={field} className="analysis-section">
                    <h3>{title}</h3>
                    <ul className="prose-list">
                      {result[field].map((item, index) => (
                        <li key={index}>
                          <AnalysisMarkdown>{item}</AnalysisMarkdown>
                        </li>
                      ))}
                    </ul>
                  </section>
                ),
            )}
            {!result.summary && analysisSections.every(([, field]) => result[field].length === 0) && (
              <Empty message="The saved analysis contains no observations." />
            )}
          </Panel>
        </div>
      ) : (
        <section className="panel">
          <Empty message="No weekly analysis has been generated yet." />
        </section>
      )}
    </>
  )
}
