import { Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, Hint } from '../../components/ui'
import { gapAction, gapLabel } from './model'

export function RecordedGaps({ gaps }: { gaps: string[] }) {
  return <section className="next-up-group" aria-label="Recorded gaps">
    <h3 className="next-up-label">Do next <Badge>Recorded</Badge>
      <Hint label="Gaps are from the saved analysis. Freshness checks cover only available recent records; complete snapshot metadata is unavailable.">
        <button type="button" className="next-up-info" aria-label="About recorded gaps"><Info size={13} /></button>
      </Hint>
    </h3>
    {gaps.length ? gaps.map((fact, index) => {
      const action = gapAction(fact)
      return <div className="next-up-action" key={index}>
        <Hint label={fact}><span className="next-up-copy" tabIndex={0}>{gapLabel(fact)}</span></Hint>
        {action && <Button asChild><Link to={action.to}>{action.label}</Link></Button>}
      </div>
    }) : <p className="muted next-up-empty">No recorded gaps in this analysis.</p>}
  </section>
}
