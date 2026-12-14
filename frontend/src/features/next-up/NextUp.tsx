import { useQuery } from '@tanstack/react-query'
import type { Dashboard } from '../../api/contracts'
import { queries } from '../../api/queries'
import { Badge, Button } from '../../components/ui'
import { Empty, ErrorState, Loading, Panel } from '../../components/shared'
import { useGenerateAnalysis } from '../analysis/useGenerateAnalysis'
import { analysisFreshness } from './model'
import { RecordedGaps } from './RecordedGaps'
import { AiAdvice } from './AiAdvice'

export function NextUp({ dashboard }: { dashboard: Dashboard }) {
  const analysis = useQuery(queries.analysis())
  const generation = useGenerateAnalysis()
  const result = analysis.data
  const freshness = result && analysisFreshness(result, dashboard.today.date, [
    ...dashboard.body.recentMetrics,
    ...(dashboard.today.dailyLog ? [dashboard.today.dailyLog] : []),
    ...(dashboard.training.latestWorkout ? [dashboard.training.latestWorkout] : []),
  ])
  const generate = <Button disabled={generation.isPending} onClick={generation.generate}>
    {generation.isPending ? 'Generating…' : 'Generate weekly analysis'}
  </Button>
  return <Panel title="Next up" className="ai-panel next-up" action={<Badge tone="accent">AI</Badge>}>
    {analysis.isPending ? <Loading compact label="Loading next up" /> : analysis.isError
      ? <ErrorState error={analysis.error} retry={() => void analysis.refetch()} /> : !result
        ? <Empty message="No weekly analysis has been generated." action={generate} /> : <>
          <div className="next-up-meta muted">
            <span>From weekly analysis · <time dateTime={result.generatedAt}>{new Intl.DateTimeFormat('en-PH', {
              month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
            }).format(new Date(result.generatedAt))}</time></span>
            {freshness?.previousWeek && <span>From a previous week</span>}
            {freshness?.updated && <span className="next-up-update">Updated since · <Button disabled={generation.isPending}
              onClick={generation.generate}>{generation.isPending ? 'Generating…' : 'Regenerate'}</Button></span>}
          </div>
          <RecordedGaps gaps={result.dataGaps} />
          <AiAdvice recommendations={result.recommendations} />
        </>}
  </Panel>
}
