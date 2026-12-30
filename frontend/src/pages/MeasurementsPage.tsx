import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Ruler, Scale, ScanLine } from 'lucide-react'
import type { FormEvent } from 'react'
import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../api/client'
import type { Dashboard, Measurement, MeasurementInput } from '../api/contracts'
import { invalidateRecordViews, queries, queryKeys } from '../api/queries'
import { DeleteRecord } from '../components/DeleteRecord'
import { deletionWarning, measurementText } from '../components/deletion'
import { ModalForm } from '../components/ModalForm'
import { progressTabs } from '../app/navigation'
import { Empty, ErrorState, Loading, PageHeader, Panel, TextLink } from '../components/shared'
import { Button, Field, Input, Segments, SelectField, Table } from '../components/ui'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { useSave } from '../hooks/useSave'
import { useUnsavedChanges } from '../hooks/useUnsavedChanges'
import { formatValue, localDate, recordDate, shiftDate } from '../utils/format'
import { fieldErrors, numberError, numberFrom } from '../utils/validation'

const TrendChart = lazy(() => import('../components/TrendChart'))

const metrics = ['Weight', 'Waist', 'Body fat'] as const
const definitions = {
  Weight: { field: 'weightKg', unit: 'kg', icon: Scale },
  Waist: { field: 'waistCm', unit: 'cm', icon: Ruler },
  'Body fat': { field: 'bodyFatPercentage', unit: '%', icon: ScanLine },
} as const
const ranges = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: 'all', label: 'All time' },
]
const weightLimits = { min: 0.01, max: 9999.99, decimals: 2 }

function MeasurementForm({
  metric,
  save,
  mobile,
  onChanged,
  onGone,
}: {
  metric: Measurement
  save: ReturnType<typeof useMeasurementSave>
  mobile: boolean
  onChanged: (changed: boolean) => void
  /** It was deleted, or changed elsewhere, so this form is out of date. */
  onGone: () => void
}) {
  const [base] = useState(metric)
  const [start] = useState({
    weightKg: String(base.weightKg ?? ''),
    waistCm: String(base.waistCm ?? ''),
    bodyFatPercentage: String(base.bodyFatPercentage ?? ''),
  })
  const [values, setValues] = useState(start)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const pending = save.isPending
  const update = (name: keyof typeof values, value: string) => {
    const next = { ...values, [name]: value }
    setValues(next)
    onChanged((Object.keys(start) as (keyof typeof values)[]).some((key) => next[key] !== start[key]))
    setErrors((current) => ({ ...current, [name]: '' }))
    if (save.isError) save.clear()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problems = fieldErrors({
      weightKg: numberError(values.weightKg, { ...weightLimits, required: true }),
      waistCm: numberError(values.waistCm, weightLimits),
      bodyFatPercentage: numberError(values.bodyFatPercentage, { min: 0.01, max: 100, decimals: 2 }),
    })
    setErrors(problems)
    if (Object.keys(problems).length) return
    const input: MeasurementInput = {
      date: base.date,
      weightKg: Number(values.weightKg),
      waistCm: numberFrom(values.waistCm),
      bodyFatPercentage: numberFrom(values.bodyFatPercentage),
    }
    save.submit({ input, base })
  }

  const serverErrors = Object.fromEntries(
    Object.entries(save.error instanceof ApiError ? save.error.fieldErrors : {}).map(([name, message]) => [
      name.replace(/^values\./, ''),
      message,
    ]),
  )
  return (
    <form className="form-stack" noValidate onSubmit={submit} aria-busy={pending}>
      <Field label="Weight (kg)" error={errors.weightKg || serverErrors.weightKg}>
        {(props) => (
          <Input
            {...props}
            inputMode="decimal"
            autoFocus={mobile}
            required
            value={values.weightKg}
            disabled={pending}
            onChange={(event) => update('weightKg', event.target.value)}
          />
        )}
      </Field>
      <Field label="Waist (cm)" hint="Optional" error={errors.waistCm || serverErrors.waistCm}>
        {(props) => (
          <Input
            {...props}
            inputMode="decimal"
            value={values.waistCm}
            disabled={pending}
            onChange={(event) => update('waistCm', event.target.value)}
          />
        )}
      </Field>
      <Field label="Body fat (%)" hint="Optional" error={errors.bodyFatPercentage || serverErrors.bodyFatPercentage}>
        {(props) => (
          <Input
            {...props}
            inputMode="decimal"
            value={values.bodyFatPercentage}
            disabled={pending}
            onChange={(event) => update('bodyFatPercentage', event.target.value)}
          />
        )}
      </Field>
      {save.isError && <ErrorState error={save.error} retry={save.retry} />}
      <DeleteRecord
        record="measurement"
        text={`${measurementText(base)}. ${deletionWarning}`}
        remove={() => api.deleteMeasurement(base)}
        onDeleted={onGone}
        onChanged={onGone}
      />
      <div className="form-footer">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? 'Saving…' : 'Save measurement'}
        </Button>
      </div>
    </form>
  )
}

function useMeasurementSave(close: () => void) {
  const cache = useQueryClient()
  return useSave({
    save: ({ input, base }: { input: MeasurementInput; base: Measurement }) => api.correctMeasurement(input, base),
    success: 'Measurement saved.',
    onCommitted: () => {
      invalidateRecordViews(cache, queryKeys.measurements)
    },
    onSaved: close,
  })
}

function MeasurementTiles({ history, body }: { history: Measurement[]; body?: Dashboard['body'] }) {
  return (
    <div className="measurement-tiles">
      {metrics.map((metric) => {
        const { field, unit, icon: Icon } = definitions[metric]
        const latest = history.find((item) => item[field] != null)
        return (
          <section className="panel measure-tile" key={metric}>
            <h2>{metric}</h2>
            <Icon size={18} className="panel-icon" aria-hidden="true" />
            <p className={`measure-value ${latest ? '' : 'measure-empty'}`}>{formatValue(latest?.[field], unit)}</p>
            {latest && (
              <time className="muted small" dateTime={latest.date}>
                {recordDate(latest.date)}
              </time>
            )}
            {metric === 'Weight' && body?.weightRemainingKg != null && (
              <p className="muted small">
                {body.weightRemainingKg > 0
                  ? `${formatValue(body.weightRemainingKg, 'kg')} left to ${formatValue(body.activeTargetKg, 'kg')}`
                  : `Target of ${formatValue(body.activeTargetKg, 'kg')} reached`}
              </p>
            )}
          </section>
        )
      })}
    </div>
  )
}

type Edit = (metric: Measurement) => void

/** Its click area covers the whole row, see `.row-button`. */
function EditDate({ metric, onEdit }: { metric: Measurement; onEdit: Edit }) {
  return (
    <button
      type="button"
      className="row-button"
      aria-haspopup="dialog"
      aria-label={`Edit ${recordDate(metric.date)}`}
      onClick={() => onEdit(metric)}
    >
      {recordDate(metric.date)}
    </button>
  )
}

/** One row per date. A phone is too narrow for a column per measurement. */
function MeasurementRows({ history, onEdit }: { history: Measurement[]; onEdit: Edit }) {
  const [shown, setShown] = useState(10)
  return (
    <>
      <ul className="measure-rows" aria-label="Measurement history">
        {history.slice(0, shown).map((item) => (
          <li key={item.id}>
            <span className="row-text">
              <EditDate metric={item} onEdit={onEdit} />
              {(item.waistCm != null || item.bodyFatPercentage != null) && (
                <span className="muted small">
                  {[
                    item.waistCm != null && `Waist ${formatValue(item.waistCm, 'cm')}`,
                    item.bodyFatPercentage != null && `Body fat ${formatValue(item.bodyFatPercentage, '%')}`,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              )}
            </span>
            <strong>{formatValue(item.weightKg, 'kg')}</strong>
          </li>
        ))}
      </ul>
      {shown < history.length && (
        <Button className="show-more" onClick={() => setShown(shown + 20)}>
          Show more
        </Button>
      )}
    </>
  )
}

export function MeasurementsPage() {
  const cache = useQueryClient()
  const history = useQuery(queries.measurements())
  const dashboard = useQuery(queries.dashboard())
  const [metric, setMetric] = useState<(typeof metrics)[number]>('Weight')
  const [range, setRange] = useState('30')
  const [editing, setEditing] = useState<Measurement>()
  const close = () => {
    setEditing(undefined)
    setChanged(false)
  }
  const mobile = useMedia(mobileMedia)
  const today = dashboard.data?.today.date ?? localDate()
  const [changed, setChanged] = useState(false)
  const unsaved = useUnsavedChanges(changed, 'This measurement will not be saved.')
  const save = useMeasurementSave(() => {
    unsaved.release()
    close()
  })
  const askToClose = () => {
    if (save.isPending) return
    unsaved.ask(() => {
      save.clear()
      close()
    })
  }
  const all = history.data ?? []
  const from = range === 'all' ? undefined : shiftDate(today, 1 - Number(range))
  const displayed = from ? all.filter((item) => item.date >= from && item.date <= today) : all
  const points = [...displayed].reverse().map((item) => ({ date: item.date, value: item[definitions[metric].field] }))

  return (
    <>
      <PageHeader
        title="Progress"
        tabs={progressTabs}
        action={
          <Button asChild variant="primary">
            <Link to="/?check-in">
              <Plus size={17} aria-hidden="true" />
              <span className="action-label">Check in</span>
            </Link>
          </Button>
        }
      />
      <ModalForm
        mobile={mobile}
        open={!!editing}
        onOpenChange={askToClose}
        title="Edit measurement"
        description={editing && `${recordDate(editing.date)}. Only what you change is saved.`}
      >
        {editing && (
          <MeasurementForm
            metric={editing}
            save={save}
            mobile={mobile}
            onChanged={setChanged}
            onGone={() => {
              invalidateRecordViews(cache, queryKeys.measurements)
              unsaved.release()
              close()
            }}
          />
        )}
      </ModalForm>
      {unsaved.question}
      {history.isPending ? (
        <Loading label="Loading measurements" />
      ) : history.isError ? (
        <ErrorState error={history.error} retry={() => void history.refetch()} />
      ) : (
        <div className="page-stack">
          <MeasurementTiles history={all} body={dashboard.data?.body} />
          <Panel
            title="Measurement trends"
            action={
              <Field label="Range">
                {(props) => <SelectField {...props} options={ranges} value={range} onChange={setRange} />}
              </Field>
            }
          >
            <Segments label="Measurement metric" value={metric} items={metrics} onChange={setMetric}>
              <Suspense fallback={<Loading label="Loading chart" />}>
                <TrendChart
                  title={metric}
                  unit={definitions[metric].unit}
                  points={points}
                  from={from ?? points[0]?.date}
                  to={from ? today : points.at(-1)?.date}
                  emptyAction={<TextLink to="/?check-in">Check in</TextLink>}
                />
              </Suspense>
            </Segments>
          </Panel>
          <Panel title="Measurement history">
            {all.length && mobile ? (
              <MeasurementRows history={all} onEdit={setEditing} />
            ) : all.length ? (
              <Table label="Measurement history">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Weight (kg)</th>
                    <th scope="col">Waist (cm)</th>
                    <th scope="col">Body fat (%)</th>
                  </tr>
                </thead>
                <tbody>
                  {all.map((item) => (
                    <tr key={item.id}>
                      <th scope="row">
                        <EditDate metric={item} onEdit={setEditing} />
                      </th>
                      <td>{formatValue(item.weightKg)}</td>
                      <td>{formatValue(item.waistCm)}</td>
                      <td>{formatValue(item.bodyFatPercentage)}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <Empty message="No measurements recorded yet." />
            )}
          </Panel>
        </div>
      )}
    </>
  )
}
