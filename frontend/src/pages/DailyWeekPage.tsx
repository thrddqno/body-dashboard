import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { queries } from '../api/queries'
import { progressTabs } from '../app/navigation'
import { ErrorState, Loading, PageHeader } from '../components/shared'
import { Button } from '../components/ui'
import { Habits } from '../features/progress/Habits'
import { RecoveryMap } from '../features/progress/RecoveryMap'
import { SleepTiming } from '../features/progress/SleepTiming'
import { WeeklyTrends } from '../features/progress/WeeklyTrends'
import { WeekTiles } from '../features/progress/WeekTiles'
import { localDate } from '../utils/format'

/** This week's sleep, steps and food. Entries are made in the check-in on Today. */
export function DailyWeekPage() {
  const dashboard = useQuery(queries.dashboard())
  const today = dashboard.data?.today.date ?? localDate()
  return (
    <>
      <PageHeader
        title="Progress"
        tabs={progressTabs}
        action={
          <Button asChild variant="primary">
            <Link to="/?check-in">
              <Plus size={17} aria-hidden="true" />
              <span className="action-label">Check in</span>
            </Link>
          </Button>
        }
      />
      <div className="page-stack">
        <WeekTiles today={today} />
        <div className="chart-pair">
          <RecoveryMap key={today} today={today} />
          {dashboard.isPending ? (
            <Loading label="Loading this week" />
          ) : dashboard.isError ? (
            <ErrorState error={dashboard.error} retry={() => void dashboard.refetch()} />
          ) : (
            <WeeklyTrends days={dashboard.data.week} calorieTarget={dashboard.data.body.goal.calorieTargetKcal} />
          )}
        </div>
        <SleepTiming today={today} />
        <Habits />
      </div>
    </>
  )
}
