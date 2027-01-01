import { useQuery } from '@tanstack/react-query'
import { Dumbbell, Footprints, Moon, Scale, Sparkles } from 'lucide-react'
import { isApp } from '../api/client'
import type { Analysis } from '../api/contracts'
import { queries } from '../api/queries'
import { progressTabs } from '../app/navigation'
import { Empty, ErrorState, Loading, PageHeader, Panel } from '../components/shared'
import { Tile, Tiles } from '../components/tiles'
import { Button } from '../components/ui'
import { AdviceList } from '../features/analysis/AdviceList'
import { AiBadge } from '../features/analysis/AiBadge'
import { AnalysisMarkdown } from '../features/analysis/AnalysisMarkdown'
import { changeText, factsOf, focusOf } from '../features/analysis/text'
import { useGenerateAnalysis } from '../hooks/useGenerateAnalysis'
import { formatValue, timestamp } from '../utils/format'

const reasons = [
  ['Why', 'interpretation', 'why'],
  ['Going well', 'strengths', 'good'],
  ['Watch out for', 'concerns', 'watch'],
] as const

function Facts({ facts, others }: Pick<ReturnType<typeof factsOf>, 'facts' | 'others'>) {
  const { sleep, steps, weight, week, month, done, missed, extra, adherence } = facts
  const workouts = [
    missed && `${missed.value} missed${missed.note && `, ${missed.note}`}`,
    extra && `${extra.value} extra`,
    adherence && `${formatValue(adherence.value)}% of planned`,
  ].filter(Boolean)
  return (
    <div className="analysis-facts">
      <Tiles label="Recorded facts when this was generated" pair>
        <Tile title="Average sleep" icon={Moon} value={sleep?.value} unit="h">
          <p className="muted small">{sleep?.note || 'Last 7 days when generated'}</p>
        </Tile>
        <Tile title="Average steps" icon={Footprints} value={steps?.value}>
          <p className="muted small">{steps?.note || 'Last 7 days when generated'}</p>
        </Tile>
        <Tile title="Weight" icon={Scale} value={weight?.value} unit="kg">
          {week && <p className="muted small">{changeText(week, 7)}</p>}
          {month && <p className="muted small">{changeText(month, 30)}</p>}
        </Tile>
        <Tile title="Workouts" icon={Dumbbell} value={done?.value} unit="done">
          {workouts.length > 0 && <p className="muted small">{workouts.join(' · ')}</p>}
        </Tile>
      </Tiles>
      {others.length > 0 && (
        <ul className="facts-list panel">
          {others.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Result({ result }: { result: Analysis }) {
  const { focus, rest } = focusOf(result.summary)
  const { facts, others } = factsOf(result.knownFacts)
  const written = reasons.filter(([, field]) => result[field].length > 0)
  return (
    <div className="analysis-bento">
      <Panel title="Focus this week" action={<AiBadge />} className="analysis-focus">
        {focus ? <p className="focus-text">{focus}</p> : <Empty message="The saved analysis has no summary." />}
        {rest && <p>{rest}</p>}
      </Panel>
      {result.recommendations.length > 0 && <AdviceList items={result.recommendations} tiles />}
      <Facts facts={facts} others={others} />
      {(written.length > 0 || result.dataGaps.length > 0) && (
        <div className="analysis-reasons">
          {written.map(([title, field, tone]) => (
            <Panel key={field} title={title} action={<AiBadge />} className={`reason-${tone}`}>
              <ul>
                {result[field].map((item, index) => (
                  <li key={index}>
                    <AnalysisMarkdown>{item}</AnalysisMarkdown>
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
          {result.dataGaps.length > 0 && (
            <Panel title="Data gaps" subtitle="When this was generated">
              <ul>
                {result.dataGaps.map((gap, index) => (
                  <li key={`${gap.code}-${index}`}>{gap.message}</li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      )}
    </div>
  )
}

export function AnalysisPage() {
  const analysis = useQuery(queries.analysis())
  const generation = useGenerateAnalysis()
  const result = analysis.data
  const period = result && factsOf(result.knownFacts).period
  return (
    <>
      <PageHeader
        title="Progress"
        tabs={progressTabs}
        description={
          result && (
            <>
              {period && `${period} · `}
              <time dateTime={result.generatedAt}>Generated {timestamp(result.generatedAt)}</time>
            </>
          )
        }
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
        <Result result={result} />
      ) : (
        <section className="panel">
          <Empty message="No weekly analysis has been generated yet." />
        </section>
      )}
    </>
  )
}
