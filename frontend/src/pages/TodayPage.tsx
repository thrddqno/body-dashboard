import { useQuery } from '@tanstack/react-query'
import { queries } from '../api/queries'
import { ErrorState, Loading, PageHeader } from '../components/shared'
import { fullDate } from '../utils/format'

import { DashboardContent } from '../features/dashboard/DashboardContent'
export function TodayPage() {
  const dashboard = useQuery(queries.dashboard())
  const weekly = useQuery(queries.weekly())
  const date = dashboard.data?.today.date
  return (
    <>
      <PageHeader
        context="Training journal"
        title="Today"
        description={date && <time dateTime={date}>{fullDate(date)}</time>}
      />
      {dashboard.isPending ? (
        <Loading label="Loading dashboard" />
      ) : dashboard.isError ? (
        <ErrorState error={dashboard.error} retry={() => void dashboard.refetch()} />
      ) : (
        <DashboardContent key={dashboard.data.today.date} data={dashboard.data} weekly={weekly} />
      )}
    </>
  )
}
