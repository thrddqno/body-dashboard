import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { Dashboard } from '../../api/contracts'
import { queries } from '../../api/queries'
import { Empty } from '../../components/shared'
import { mobileMedia, useMedia } from '../../hooks/useMedia'
import { NextUp } from '../next-up/NextUp'

import type { WeeklyAnalytics } from '../../api/contracts'
import { BodyTarget, DailyCheckIn } from './CheckIns'
import { RecentSessions } from './RecentSessions'
import { SessionPanel } from './SessionPanel'
import { WeekStrip } from './WeekStrip'
import { WeeklySummary } from './WeeklySummary'
import { WeeklyTrends } from './WeeklyTrends'
export function DashboardContent({
  data,
  weekly,
}: {
  data: Dashboard
  weekly: ReturnType<typeof useQuery<WeeklyAnalytics>>
}) {
  const today = data.today.date
  const mobile = useMedia(mobileMedia)
  const [selection, setSelection] = useState(today)
  const day = data.week.find((item) => item.date === selection) ?? data.week[0]
  const plan = useQuery(queries.plan(day?.date ?? today, day?.plannedWorkoutType ?? undefined))
  if (!day) return <Empty message="No training week available." />
  return (
    <div className="dashboard-layout">
      <div className="dashboard-main">
        <SessionPanel day={day} today={today} plan={plan} />
        {mobile && (
          <>
            <NextUp />
            <DailyCheckIn data={data} />
          </>
        )}
        <WeekStrip days={data.week} today={today} selection={selection} onSelect={setSelection} />
        <WeeklyTrends days={data.week} calorieTarget={data.body.goal.calorieTargetKcal} />
        {!mobile && (
          <div className="dashboard-bottom">
            <RecentSessions date={today} />
          </div>
        )}
      </div>
      <aside className="dashboard-rail" aria-label="Check-ins and goals">
        {!mobile && (
          <>
            <NextUp />
            <DailyCheckIn data={data} />
          </>
        )}
        <WeeklySummary weekly={weekly} />
        <BodyTarget body={data.body} />
      </aside>
      {mobile && (
        <div className="dashboard-bottom">
          <RecentSessions date={today} />
        </div>
      )}
    </div>
  )
}
