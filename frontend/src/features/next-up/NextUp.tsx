import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import type { Dashboard } from '../../api/contracts'
import { queries } from '../../api/queries'
import { Badge, Button } from '../../components/ui'
import { Empty, ErrorState, Loading, Panel, TextLink } from '../../components/shared'
import { timestamp } from '../../utils/format'
import { useGenerateAnalysis } from '../analysis/useGenerateAnalysis'
import { workoutLogUrl } from '../workouts'
import { analysisFreshness, gapAction } from './model'

export function NextUp({ dashboard }: { dashboard: Dashboard }) {
  const analysis = useQuery(queries.analysis())
  const generation = useGenerateAnalysis()
  const today = dashboard.today.date
  const plan = useQuery(queries.plan(today))
  const sessions = useQuery(queries.workouts({ from: today, to: today }))
  const pendingSession = sessions.data?.find(record => record.workoutType !== 'REST' && record.status === 'PLANNED')
  const completed = sessions.data?.some(record => record.workoutType !== 'REST' && record.status === 'COMPLETED')
  const scheduled = sessions.isSuccess && plan.isSuccess && plan.data && plan.data.workoutType !== 'REST' && !completed
  const result = analysis.data
  const freshness = result && analysisFreshness(result, dashboard.today.date, [
    ...dashboard.body.recentMetrics,
    ...(dashboard.today.dailyLog ? [dashboard.today.dailyLog] : []),
    ...(dashboard.training.latestWorkout ? [dashboard.training.latestWorkout] : []),
  ])
  const generate = <Button variant="primary" disabled={generation.isPending} onClick={generation.generate}>
    {generation.isPending ? 'Generating…' : 'Generate weekly analysis'}
  </Button>
  return <Panel title="Next up" className="ai-panel next-up" action={<Badge tone="accent">AI</Badge>}>
    {analysis.isPending ? <Loading compact label="Loading next up" /> : analysis.isError
      ? <ErrorState error={analysis.error} retry={() => void analysis.refetch()} /> : !result
        ? <Empty message="No weekly analysis has been generated." action={generate} /> : <>
          <p className="muted small">From the weekly analysis · <time dateTime={result.generatedAt}>{timestamp(result.generatedAt)}</time></p>
          {freshness?.previousWeek && <Badge>From a previous week</Badge>}
          {freshness?.updated && <div className="next-up-update"><p>Updated since this analysis</p>
            <Button disabled={generation.isPending} onClick={generation.generate}>{generation.isPending ? 'Generating…' : 'Regenerate'}</Button></div>}
          <p className="next-up-summary">{result.summary || 'No summary available.'}</p>
          {result.recommendations.length ? <ol className="next-up-recommendations">
            {result.recommendations.slice(0, 3).map((recommendation, index) => <li key={index}>{recommendation}</li>)}
          </ol> : <p className="muted">No recommendations in this analysis.</p>}
          {result.dataGaps.length > 0 && <section aria-label="Recorded gaps" className="next-up-facts">
            <h3>Recorded gaps at generation</h3>
            {result.dataGaps.map(gapAction).filter(action => action !== null).slice(0, 3).map((action, index) => <div className="next-up-action" key={action.fact}>
              <p className="muted small">Fact: {action.fact}</p>
              <Button asChild variant={index === 0 ? 'primary' : 'secondary'}><Link to={action.to}>{action.label}</Link></Button>
            </div>)}
            {result.dataGaps.filter(fact => !gapAction(fact)).map((fact, index) => <p className="muted small" key={index}>Fact: {fact}</p>)}
          </section>}
          {scheduled && plan.data && <section className="next-up-facts" aria-label="Scheduled session">
            <p className="muted small">Fact: {plan.data.title} is scheduled today.</p>
            <Button asChild><Link to={pendingSession ? `/workouts/${pendingSession.id}` : workoutLogUrl(today, plan.data.workoutType)}>
              {pendingSession ? 'View workout' : 'Start workout'}
            </Link></Button>
          </section>}
          <p className="muted small">Freshness checks cover available recent records. Analysis readiness and complete snapshot metadata are unavailable.</p>
          <TextLink to="/analysis">See all {result.recommendations.length} recommendations</TextLink>
        </>}
  </Panel>
}
