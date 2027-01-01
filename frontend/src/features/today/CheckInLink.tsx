import { forwardRef, type ComponentProps } from 'react'
import { Link } from 'react-router-dom'
import { checkInUrl } from './links'

type Props = Omit<ComponentProps<typeof Link>, 'to'> & { date: string; today: string; part?: 'sleep' | 'notes' }

/** Opens the check-in over the page. Closing it goes back, so Android's back button closes it too. */
export const CheckInLink = forwardRef<HTMLAnchorElement, Props>(function CheckInLink(
  { date, today, part, ...props },
  ref,
) {
  return <Link {...props} ref={ref} to={checkInUrl(date, today, part)} state={{ opened: true }} preventScrollReset />
})
