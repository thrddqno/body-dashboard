import { Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, Hint } from '../../components/ui'
import type { DataGap } from '../../api/contracts'
import { gapAction, gapLabel } from './model'

export function RecordedGaps({ gaps }: { gaps: DataGap[] }) {
  return (
    <section className="next-up-group" aria-label="Recorded gaps">
      <h3 className="next-up-label">
        Do next <Badge>Recorded</Badge>
        <Hint label="Gaps are from the saved analysis. Updated since means a measurement, daily log, or workout changed after it was generated.">
          <button type="button" className="next-up-info" aria-label="About recorded gaps">
            <Info size={13} />
          </button>
        </Hint>
      </h3>
      {gaps.length ? (
        gaps.map((gap, index) => {
          const action = gapAction(gap.code)
          return (
            <div className="next-up-action" key={`${gap.code}-${index}`}>
              <Hint label={gap.message}>
                <span className="next-up-copy" tabIndex={0}>
                  {gapLabel(gap)}
                </span>
              </Hint>
              {action && (
                <Button asChild>
                  <Link to={action.to}>{action.label}</Link>
                </Button>
              )}
            </div>
          )
        })
      ) : (
        <p className="muted next-up-empty">No recorded gaps in this analysis.</p>
      )}
    </section>
  )
}
