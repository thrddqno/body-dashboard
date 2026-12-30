import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '../api/client'
import type { Routine, Schedule, Weekday } from '../api/contracts'
import { invalidatePlans, queries } from '../api/queries'
import { trainingTabs } from '../app/navigation'
import { ErrorState, Loading, PageHeader } from '../components/shared'
import { Button } from '../components/ui'
import { exercisesQuery } from '../features/exercises/catalog'
import { mainMuscles } from '../features/exercises/muscles'
import { plannedHeat } from '../features/routines/prescription'
import { SettingsList } from '../features/settings/SettingsList'
import { dateLabel, localDate, shiftDate, workoutType } from '../utils/format'

const monday = '2024-01-01'
const week = Array.from({ length: 7 }, (_, index) => {
  const label = dateLabel(shiftDate(monday, index), { weekday: 'long' })
  return { label, day: label.toUpperCase() as Weekday }
})

function summary({ exercises }: Routine) {
  const count = `${exercises.length} ${exercises.length === 1 ? 'exercise' : 'exercises'}`
  const muscles = mainMuscles(plannedHeat(exercises))
  return muscles ? `${count}: ${muscles.toLowerCase()}` : count
}

function Week({ routines, schedule }: { routines: Routine[]; schedule: Schedule }) {
  const cache = useQueryClient()
  // Muscles come from the exercise list.
  useQuery(exercisesQuery)
  const change = useMutation({
    mutationFn: (days: Schedule) => api.saveSchedule(days),
    onSuccess: (saved) => {
      cache.setQueryData(queries.schedule().queryKey, saved)
      invalidatePlans(cache)
    },
    onError: (error, days) =>
      toast.error(error.message, { action: { label: 'Retry', onClick: () => change.mutate(days) } }),
  })
  const today = dateLabel(localDate(), { weekday: 'long' })
  const options = [
    ...routines.map((routine) => ({ value: routine.id, label: workoutType(routine.name) })),
    { value: '', label: 'Rest' },
  ]
  // While saving, the row already shows the new choice.
  const shown = { ...schedule, ...(change.isPending ? change.variables : {}) }
  return (
    <SettingsList
      groups={[
        {
          title: 'Your week',
          note: 'A change starts today. Past days keep what was planned.',
          items: week.map(({ label, day }) => ({
            kind: 'choice',
            label,
            detail: label === today ? 'Today' : undefined,
            value: shown[day] ?? '',
            options,
            disabled: change.isPending,
            onChange: (routine) => change.mutate({ [day]: routine || null }),
          })),
        },
        {
          title: 'Your routines',
          note: routines.length ? undefined : 'No routines yet.',
          items: routines.map((routine) => ({
            kind: 'link',
            to: `/training/routines/${routine.id}`,
            label: workoutType(routine.name),
            detail: summary(routine),
          })),
        },
      ]}
    />
  )
}

export function RoutinesPage() {
  const routines = useQuery(queries.routines())
  const schedule = useQuery(queries.schedule())
  const failed = [routines, schedule].find((query) => query.isError)
  return (
    <>
      <PageHeader
        title="Training"
        tabs={trainingTabs}
        action={
          <Button asChild variant="primary">
            <Link to="/training/routines/new">
              <Plus size={17} aria-hidden="true" />
              <span className="action-label">New routine</span>
            </Link>
          </Button>
        }
      />
      {failed ? (
        <ErrorState error={failed.error} retry={() => void failed.refetch()} />
      ) : !routines.data || !schedule.data ? (
        <Loading label="Loading routines" />
      ) : (
        <div className="plan-lists">
          <Week routines={routines.data.filter((routine) => !routine.archived)} schedule={schedule.data} />
        </div>
      )}
    </>
  )
}
