import type { TrainingPlan } from '../../api/contracts'
import { Disclosure } from '../../components/ui'

export function PlanDetails({ plan }: { plan: TrainingPlan }) {
  const extra = [
    ['Warm-up', plan.warmup],
    ['Guardrails', plan.guardrails],
    ['Optional', plan.optional],
  ] as const
  return (
    <>
      {plan.exercises.length > 0 && (
        <ul className="plan-exercises">
          {plan.exercises.map((exercise, index) => (
            <li key={`${exercise.name}-${index}`}>
              <span>{exercise.name}</span>
              <span className="muted">
                {exercise.setPrescription ??
                  [
                    exercise.sets != null ? `${exercise.sets} sets` : null,
                    exercise.reps ? `${exercise.reps} reps` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
      {(extra.some(([, list]) => list.length > 0) ||
        plan.exercises.some((exercise) => exercise.rir || exercise.rest || exercise.notes)) && (
        <Disclosure label="Guidance">
          {extra
            .filter(([, list]) => list.length > 0)
            .map(([title, list]) => (
              <div key={title}>
                <h3>{title}</h3>
                <ul className="prose-list">
                  {list.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          {plan.exercises.some((exercise) => exercise.rir || exercise.rest || exercise.notes) && (
            <div>
              <h3>Exercise cues</h3>
              <ul className="prose-list">
                {plan.exercises.map((exercise, index) => {
                  const cues = [
                    exercise.rir && `RIR ${exercise.rir}`,
                    exercise.rest && `Rest ${exercise.rest}`,
                    exercise.notes,
                  ].filter(Boolean)
                  return cues.length ? (
                    <li key={index}>
                      <strong>{exercise.name}</strong> · {cues.join(' · ')}
                    </li>
                  ) : null
                })}
              </ul>
            </div>
          )}
        </Disclosure>
      )}
    </>
  )
}
