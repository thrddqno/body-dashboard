import { ArrowRight, ClipboardList, Scale, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Dashboard } from '../../api/contracts'
import { Panel } from '../../components/shared'
import { Button } from '../../components/ui'
import { formatValue, shortDate } from '../../utils/format'

export function DailyCheckIn({ data }: { data: Dashboard }) {
  const latest = data.body.recentMetrics[0]
  const date = data.today.date
  return (
    <Panel title="Daily check-in" className="check-in-panel">
      <div className="check-in-row">
        <span className="check-icon">
          <ClipboardList size={17} aria-hidden="true" />
        </span>
        <div>
          <span>Daily log</span>
          <strong>{data.today.dailyLog ? 'Recorded' : 'Not recorded'}</strong>
        </div>
        <Button asChild variant="ghost" className="icon-button">
          <Link to={`/daily-log/${date}`} aria-label="Open daily log">
            <ArrowRight size={17} />
          </Link>
        </Button>
      </div>
      <div className="check-in-row">
        <span className="check-icon">
          <Scale size={17} aria-hidden="true" />
        </span>
        <div>
          <span>Latest weight{latest && ` · ${shortDate(latest.date)}`}</span>
          <strong>{formatValue(data.body.currentWeightKg, 'kg')}</strong>
        </div>
        <Button asChild variant="ghost" className="icon-button">
          <Link to="/measurements" aria-label="Open measurements">
            <ArrowRight size={17} />
          </Link>
        </Button>
      </div>
    </Panel>
  )
}

export function BodyTarget({ body }: { body: Dashboard['body'] }) {
  const goal = body.goal
  return (
    <Panel
      title="Body target"
      subtitle="Current weight goal"
      action={<Target size={18} className="panel-icon" aria-hidden="true" />}
    >
      <p className="target-value">{formatValue(body.activeTargetKg, 'kg')}</p>
      {body.weightRemainingKg != null && <p className="muted">{formatValue(body.weightRemainingKg, 'kg')} remaining</p>}
      <dl className="stat-rows target-rows">
        <div>
          <dt>Baseline</dt>
          <dd>{formatValue(goal.baselineWeightKg, 'kg')}</dd>
        </div>
        <div>
          <dt>Later target</dt>
          <dd>
            {formatValue(goal.stage2MinKg)}–{formatValue(goal.stage2MaxKg, 'kg')}
          </dd>
        </div>
        <div>
          <dt>Daily calorie target</dt>
          <dd>{formatValue(goal.calorieTargetKcal, 'kcal')}</dd>
        </div>
      </dl>
    </Panel>
  )
}
