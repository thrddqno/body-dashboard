import { useQuery } from '@tanstack/react-query'
import { isApp } from '../../api/client'
import { queries } from '../../api/queries'
import { Empty, ErrorState, Loading, Panel } from '../../components/shared'
import { Badge, Button } from '../../components/ui'
import { useGenerateAnalysis } from '../../hooks/useGenerateAnalysis'
import { shortTimestamp } from '../../utils/format'
import { AiAdvice } from './AiAdvice'
import { RecordedGaps } from './RecordedGaps'

export function NextUp() {
  const analysis = useQuery(queries.analysis())
  const generation = useGenerateAnalysis()
  const result = analysis.data
  const generate = isApp ? undefined : (
    <Button className="button-sm" disabled={generation.isPending} onClick={generation.generate}>
      {generation.isPending ? 'Generating…' : 'Generate weekly analysis'}
    </Button>
  )
  return (
    <Panel title="Next up" className="ai-panel next-up" action={<Badge tone="accent">AI</Badge>}>
      {analysis.isPending ? (
        <Loading compact label="Loading next up" />
      ) : analysis.isError ? (
        <ErrorState error={analysis.error} retry={() => void analysis.refetch()} />
      ) : !result ? (
        <Empty message="No weekly analysis has been generated." action={generate} />
      ) : (
        <>
          <div className="next-up-meta muted">
            <span>
              From weekly analysis · <time dateTime={result.generatedAt}>{shortTimestamp(result.generatedAt)}</time>
            </span>
            {result.freshness.previousWeek && <span>From a previous week</span>}
            {result.freshness.updatedSinceGenerated && (
              <span className="next-up-update">
                Updated since
                {!isApp && (
                  <>
                    {' '}
                    ·{' '}
                    <Button className="button-sm" disabled={generation.isPending} onClick={generation.generate}>
                      {generation.isPending ? 'Generating…' : 'Regenerate'}
                    </Button>
                  </>
                )}
              </span>
            )}
          </div>
          <RecordedGaps gaps={result.dataGaps} />
          <AiAdvice recommendations={result.recommendations} />
        </>
      )}
    </Panel>
  )
}
