import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, Download, Share2, Trash2, Trophy, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { Workout } from '../api/contracts'
import { queries } from '../api/queries'
import { ErrorState, Loading } from '../components/shared'
import { Button } from '../components/ui'
import { dateLabel, durationText, formatValue, workoutType } from '../utils/format'
import { cardScale, chooseSide, drawCard, drawSticker, setLabel, type Card, type Side, type Style } from './card'
import { muscleHeat } from '../features/exercises/muscles'
import { PhotoCamera } from './PhotoCamera'
import { photoQuery, photosQuery, removePhoto, sendCard, type Photo } from './photos'
import { heaviestSet, newRecords, numberInWeek, workoutVolume } from './rules'

const shortDay = (date: string) => dateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' })

/** Reads the workouts the phone has, so records are right offline too. */
function useCard(workout: Workout) {
  const all = useQuery(queries.workouts())
  if (!all.data) return { all, card: null, unknown: [] }
  const exercises = [...workout.exercises].sort((a, b) => a.orderIndex - b.orderIndex)
  const names = [...new Set(exercises.map((exercise) => exercise.exerciseName))]
  const { heat, unknown } = muscleHeat(exercises)
  const card: Card = {
    type: workout.workoutType,
    date: workout.date,
    volumeKg: workoutVolume(workout),
    sets: exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0),
    best: names.flatMap((name) => heaviestSet([workout], name) ?? []),
    records: newRecords(all.data, workout),
    numberInWeek: numberInWeek(all.data, workout),
    heat,
  }
  return { all, card, unknown }
}

function Done({ workout, card, photo }: { workout: Workout; card: Card; photo?: string }) {
  const navigate = useNavigate()
  const cache = useQueryClient()
  const remove = useMutation({
    mutationFn: () => removePhoto(String(workout.id)),
    onSuccess: () => cache.invalidateQueries({ queryKey: photosQuery.queryKey }),
  })
  const leave = () => {
    const { idx } = (window.history.state ?? {}) as { idx?: number }
    void (idx ? navigate(-1) : navigate('/', { replace: true }))
  }
  return (
    <div className="phone-page workout-done">
      <header className="logger-bar">
        <time className="muted" dateTime={workout.date}>
          {shortDay(workout.date)}
        </time>
        <Button variant="ghost" onClick={leave}>
          Done
        </Button>
      </header>
      <div>
        <h1>{workoutType(workout.workoutType)}, done</h1>
        <p className="muted">Saved on this phone</p>
      </div>
      <dl className="panel done-stats">
        {workout.durationMinutes != null && (
          <div>
            <dd>{durationText(workout.durationMinutes)}</dd>
            <dt>duration</dt>
          </div>
        )}
        <div>
          <dd>{formatValue(Math.round(card.volumeKg))}</dd>
          <dt>kg lifted</dt>
        </div>
        <div>
          <dd>{card.sets}</dd>
          <dt>{card.sets === 1 ? 'set' : 'sets'}</dt>
        </div>
        <div>
          <dd>{card.best.length}</dd>
          <dt>{card.best.length === 1 ? 'exercise' : 'exercises'}</dt>
        </div>
      </dl>
      {card.records.length > 0 && (
        <section className="phone-list" aria-label="New records">
          {card.records.map((record) => (
            <div key={record.name} className="phone-row">
              <span className="row-icon row-record">
                <Trophy size={20} aria-hidden="true" />
              </span>
              <span className="row-text">
                <strong>New record</strong>
                <span className="muted small">
                  {record.name}, {setLabel(record)}
                </span>
              </span>
            </div>
          ))}
        </section>
      )}
      <div className="done-photo">
        {photo && <img src={photo} alt="Your workout" />}
        <Link className="add-photo" to="?camera">
          <Camera size={26} aria-hidden="true" />
          {photo ? 'Change photo' : 'Add photo'}
        </Link>
        {photo && (
          <Button variant="ghost" disabled={remove.isPending} onClick={() => remove.mutate()}>
            <Trash2 size={18} aria-hidden="true" />
            Remove photo
          </Button>
        )}
      </div>
      {remove.error && (
        <p role="alert" className="field-error">
          {remove.error.message}
        </p>
      )}
      <Button asChild variant="primary" className="log-set">
        <Link to="?share">
          <Share2 size={20} aria-hidden="true" />
          Share workout
        </Link>
      </Button>
      <p className="muted small save-note">Nothing is posted until you choose where</p>
    </div>
  )
}

const styles: { value: Style; label: string }[] = [
  { value: 'stats', label: 'Stats' },
  { value: 'record', label: 'Record' },
  { value: 'list', label: 'List' },
  { value: 'muscles', label: 'Muscles' },
  { value: 'plain', label: 'No photo' },
]

function CardCanvas(props: {
  card: Card
  look: Style
  side: Side
  photo: Photo
  scale: number
  sticker?: boolean
  label?: string
}) {
  const { card, look, side, photo, scale, sticker, label } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (sticker) drawSticker(canvas.current!, scale, look, card)
    else drawCard(canvas.current!, scale, look, side, card, photo)
  })
  return <canvas ref={canvas} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} />
}

function Share(props: { workout: Workout; card: Card; unknown: string[]; url?: string }) {
  const { workout, card, unknown, url } = props
  const navigate = useNavigate()
  const photo = useQuery(photoQuery(String(workout.id), url))
  const [chosen, setChosen] = useState<Style | null>(null)
  const [picked, setPicked] = useState<Side | null>(null)
  const [cutOut, setCutOut] = useState(false)
  const share = useMutation({
    mutationFn: async (action: 'share' | 'saveToGallery') => {
      const canvas = document.createElement('canvas')
      if (sticker) drawSticker(canvas, cardScale, look, card)
      else drawCard(canvas, cardScale, look, sideOf(look), card, photo.data ?? null)
      await sendCard(action, canvas, sticker ? 'png' : 'jpeg')
    },
    onSuccess: (_, action) => {
      if (action === 'saveToGallery') toast.success('Saved to your gallery.')
    },
  })
  if (photo.isPending) return <Loading label="Preparing cards" />
  if (photo.isError) return <ErrorState error={photo.error} retry={() => void photo.refetch()} />
  const { data } = photo
  const look = chosen ?? (data ? 'stats' : 'plain')
  const sticker = cutOut && look !== 'plain'
  const sideOf = (style: Style): Side =>
    picked ?? (data ? chooseSide(style, card.best.length, data.box, data.faces) : 'bottom')
  const available = styles.filter(
    ({ value }) =>
      (value !== 'record' || card.records.length > 0) && (value !== 'muscles' || Object.keys(card.heat).length > 0),
  )
  return (
    <div className="phone-page share-page">
      <header className="logger-bar">
        <Button variant="ghost" className="icon-button" aria-label="Close" onClick={() => void navigate(-1)}>
          <X size={24} aria-hidden="true" />
        </Button>
        <h1>Share workout</h1>
      </header>
      <div className={sticker ? 'card-preview cut-out' : 'card-preview'}>
        <CardCanvas
          card={card}
          look={look}
          side={sideOf(look)}
          photo={data}
          scale={3}
          sticker={sticker}
          label={`${styles.find(({ value }) => value === look)!.label} card for ${workoutType(card.type)}, ${shortDay(card.date)}`}
        />
      </div>
      <div className="card-styles" role="group" aria-label="Card style">
        {available.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={value === look} onClick={() => setChosen(value)}>
            <CardCanvas card={card} look={value} side={sideOf(value)} photo={data} scale={0.75} />
            {label}
          </button>
        ))}
      </div>
      {sticker && <p className="muted small save-note">Save it, then add it over a photo in your story</p>}
      {look === 'muscles' && unknown.length > 0 && (
        <p className="muted small">Not shown, muscles unknown: {unknown.join(', ')}</p>
      )}
      {look !== 'plain' && (
        <div className="text-side" role="group" aria-label="Text position">
          {(['top', 'bottom'] as const).map((side) => (
            <button
              key={side}
              type="button"
              aria-pressed={!sticker && sideOf(look) === side}
              onClick={() => {
                setCutOut(false)
                setPicked(side)
              }}
            >
              {side === 'top' ? 'Top' : 'Bottom'}
            </button>
          ))}
          <button type="button" aria-pressed={sticker} onClick={() => setCutOut(true)}>
            No background
          </button>
        </div>
      )}
      {share.error && (
        <p role="alert" className="field-error">
          {share.error.message}
        </p>
      )}
      <div className="share-actions">
        {!sticker && (
          <Button asChild>
            <Link to="?camera" replace>
              <Camera size={20} aria-hidden="true" />
              {data ? 'Change photo' : 'Add photo'}
            </Link>
          </Button>
        )}
        <Button disabled={share.isPending} onClick={() => share.mutate('saveToGallery')}>
          <Download size={20} aria-hidden="true" />
          Save to gallery
        </Button>
        <Button
          variant="primary"
          className={sticker ? undefined : 'share-wide'}
          disabled={share.isPending}
          onClick={() => share.mutate('share')}
        >
          <Share2 size={20} aria-hidden="true" />
          Share
        </Button>
      </div>
    </div>
  )
}

export default function ShareWorkout({ workout, step }: { workout: Workout; step: 'done' | 'camera' | 'share' }) {
  const navigate = useNavigate()
  const { all, card, unknown } = useCard(workout)
  const photos = useQuery(photosQuery)
  const id = String(workout.id)
  // Back from the cards returns to the workout, not to the camera.
  if (step === 'camera') return <PhotoCamera id={id} onSaved={() => void navigate('?share', { replace: true })} />
  const failed = [all, photos].find((query) => query.isError)
  if (failed) return <ErrorState error={failed.error} retry={() => void failed.refetch()} />
  if (!card || !photos.data) return <Loading label="Loading workout" />
  const url = photos.data[id]
  return step === 'share' ? (
    <Share workout={workout} card={card} unknown={unknown} url={url} />
  ) : (
    <Done workout={workout} card={card} photo={url} />
  )
}
