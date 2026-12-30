import { useEffect, useState } from 'react'
import { elapsedTime } from '../../utils/format'

/** Counts up from when the workout was started. */
export function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return <span role="timer">{elapsedTime(now - Date.parse(since))}</span>
}
