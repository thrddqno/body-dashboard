import { useQuery } from '@tanstack/react-query'
import { useId, useState, type ReactNode } from 'react'
import { isApp } from '../../api/client'
import type { Analysis } from '../../api/contracts'
import { queries } from '../../api/queries'
import { settingsApi, settingsKey } from '../../api/settings'
import { ErrorState, Loading, TextLink } from '../../components/shared'
import { Button } from '../../components/ui'
import { useGenerateAnalysis } from '../../hooks/useGenerateAnalysis'
import { shiftDate, workoutType } from '../../utils/format'
import { AiBadge } from '../analysis/AiBadge'
import { adviceOf, focusOf, plainText } from '../analysis/text'
import { dayUrl } from './links'
import { dayPhrase, nextWorkout } from './model'

const manila = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Manila',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

function Block({ ai, actions, children }: { ai?: boolean; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="up-next panel" aria-label="Up next">
      <header>
        <h2>Up next</h2>
        {ai && <AiBadge />}
        <div>{actions}</div>
      </header>
      {children}
    </section>
  )
}

/** Runs the weekly analysis. The website and the AI analysis page share the run, so neither starts a second one. */
function UpdateButton({ label, primary }: { label: string; primary?: boolean }) {
  const { generate, isPending } = useGenerateAnalysis()
  return (
    <Button variant={primary ? 'primary' : 'ghost'} onClick={generate} disabled={isPending} aria-live="polite">
      {isPending ? 'Updating…' : label}
    </Button>
  )
}

function Plan({ plan }: { plan: Analysis }) {
  const [open, setOpen] = useState(false)
  const why = useId()
  const { focus, rest } = focusOf(plan.summary)
  const { previousWeek, updatedSinceGenerated } = plan.freshness
  const reasons = plan.interpretation.map(plainText).filter(Boolean)
  return (
    <Block
      ai
      actions={
        <>
          {reasons.length > 0 && (
            <Button variant="ghost" aria-expanded={open} aria-controls={why} onClick={() => setOpen(!open)}>
              {open ? 'Hide why' : 'See why'}
            </Button>
          )}
          {/* The phone app has no connection of its own to the AI. */}
          {!isApp && <UpdateButton label="Update plan" primary={previousWeek} />}
        </>
      }
    >
      {focus && <h3>{focus}</h3>}
      {rest && <p>{rest}</p>}
      {plan.recommendations.length > 0 && (
        <ol aria-label="What to do">
          {plan.recommendations.map((text, index) => {
            const { cue, action } = adviceOf(text)
            return (
              <li key={index}>
                <div>
                  {cue && <strong>{plainText(cue)}</strong>}
                  <p>{plainText(action)}</p>
                </div>
              </li>
            )
          })}
        </ol>
      )}
      <div id={why} className="up-next-why" hidden={!open}>
        <h3>Why</h3>
        {reasons.map((text, index) => (
          <p key={index}>{text}</p>
        ))}
      </div>
      <p className="up-next-age">
        From <time dateTime={plan.generatedAt}>{manila.format(new Date(plan.generatedAt))}</time>.
        {previousWeek && ' This plan is from last week.'}
        {updatedSinceGenerated && ' Your records changed since.'}
      </p>
    </Block>
  )
}

/** The next workout of the schedule, for when no AI writes a plan. */
function Scheduled({ today }: { today: string }) {
  const coming = useQuery(queries.days({ from: today, to: shiftDate(today, 13) }))
  const next = nextWorkout(coming.data ?? [])
  return (
    <Block>
      {coming.isError ? (
        <ErrorState error={coming.error} retry={() => void coming.refetch()} />
      ) : coming.isPending ? (
        <Loading compact label="Loading your schedule" />
      ) : next ? (
        <>
          <h3>{`${workoutType(next.workoutType!)} is ${dayPhrase(next.date, today)}.`}</h3>
          <TextLink to={dayUrl(next.date, today)}>See the workout</TextLink>
        </>
      ) : (
        <p>
          No workout is planned in the next two weeks. <TextLink to="/training">Plan my week</TextLink>
        </p>
      )}
    </Block>
  )
}

/** The latest AI plan, the same on every day. Opening it never starts a new run. */
export function NextUp({ today }: { today: string }) {
  const analysis = useQuery(queries.analysis())
  // The app cannot ask. There, a plan that came with the last sync is shown, whatever is set up now.
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: ({ signal }) => settingsApi.get(signal),
    enabled: !isApp,
  })
  if (settings.data?.config.provider === 'NONE') return <Scheduled today={today} />
  if (analysis.data) return <Plan plan={analysis.data} />
  if (analysis.isPending || settings.isLoading)
    return (
      <div className="up-next-loading">
        <Block ai>
          <Loading label="Loading your plan" />
        </Block>
      </div>
    )
  if (analysis.isError)
    return (
      <Block ai>
        <ErrorState error={analysis.error} retry={() => void analysis.refetch()} />
      </Block>
    )
  return (
    <Block ai actions={!isApp && <UpdateButton label="Make a plan" primary />}>
      <h3>No plan yet</h3>
      <p>
        {isApp
          ? 'Make one on the website. It shows here after the next sync.'
          : 'The AI reads your records and plans what comes next.'}
      </p>
    </Block>
  )
}
