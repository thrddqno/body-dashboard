import { useQuery } from '@tanstack/react-query'
import { queries } from '../api/queries'
import { ErrorState, Loading, PageHeader } from '../components/shared'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { fullDate } from '../utils/format'

import { DashboardContent } from '../features/dashboard/DashboardContent'
import { PhoneToday } from '../features/phone/PhoneToday'
export function TodayPage() {
  const dashboard = useQuery(queries.dashboard())
  const weekly = useQuery(queries.weekly())
  const mobile = useMedia(mobileMedia)
  const date = dashboard.data?.today.date
  if (mobile && dashboard.data)
    return <PhoneToday key={dashboard.data.today.date} data={dashboard.data} weekly={weekly.data} />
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
