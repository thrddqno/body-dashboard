import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { phoneQuery } from './phone'

/** Says nothing when all is sent: being offline is normal. */
export default function WaitingChanges() {
  const waiting = useQuery(phoneQuery).data?.waiting
  if (!waiting) return null
  return (
    <Link to="/you/data" className="muted small">
      {waiting} {waiting === 1 ? 'change' : 'changes'} waiting to sync
    </Link>
  )
}
