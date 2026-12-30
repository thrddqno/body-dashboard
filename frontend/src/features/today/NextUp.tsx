import { useQuery } from '@tanstack/react-query'
import { isApp } from '../../api/client'
import { queries } from '../../api/queries'
import { ErrorState, Loading, Panel, TextLink } from '../../components/shared'
import { shortTimestamp } from '../../utils/format'
import { AdviceList } from '../analysis/AdviceList'
import { AiBadge } from '../analysis/AiBadge'
import { focusOf } from '../analysis/text'

/** The focus and actions of the last weekly analysis, with its age. */
export function NextUp() {
  const analysis = useQuery(queries.analysis())
  const result = analysis.data
  return (
    <Panel
      title={result?.freshness.previousWeek ? 'Your last plan' : 'Your plan this week'}
      className="plan-tile"
      action={<AiBadge />}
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
        <Loading compact label="Loading your plan" />
      ) : analysis.isError ? (
        <ErrorState error={analysis.error} retry={() => void analysis.refetch()} />
      ) : result ? (
        <>
          {result.summary && <p className="plan-focus">{focusOf(result.summary).focus}</p>}
          {result.recommendations.length ? (
            <AdviceList items={result.recommendations} />
          ) : (
            <p className="muted">The last weekly analysis has no advice.</p>
          )}
        </>
      ) : (
        <p className="muted">No weekly analysis has been generated yet.</p>
      )}
      {(result || !isApp) && (
        <TextLink to="/progress/analysis">{result ? 'See why' : 'Generate a weekly analysis'}</TextLink>
      )}
    </Panel>
  )
}
