import { Sparkles } from 'lucide-react'
import { Badge } from '../../components/ui'

/** On everything the AI wrote, so its words are never taken for records. */
export const AiBadge = () => (
  <Badge tone="accent">
    <Sparkles size={13} aria-hidden="true" />
    AI
  </Badge>
)
