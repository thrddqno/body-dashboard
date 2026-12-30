import { useMutation, useQuery } from '@tanstack/react-query'
import { Camera, Download, Share2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { queries } from '../api/queries'
import { ErrorState, Loading, NotFound } from '../components/shared'
import { Button } from '../components/ui'
import { dateLabel, isDate, localDate } from '../utils/format'
import { cardScale } from './card'
import { dayCard, daySide, drawDay, finishedOn, type DayCard, type DayLook } from './dayCard'
import { photoQuery, photosQuery, sendCard, type Photo } from './photos'

const looks: { value: DayLook; label: string }[] = [
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'paper', label: 'Paper' },
  { value: 'sticker', label: 'No background' },
]

function Preview({ card, look, photo, label }: { card: DayCard; look: DayLook; photo: Photo; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => drawDay(canvas.current!, 3, card, look, photo))
  return <canvas ref={canvas} role="img" aria-label={label} />
}

function Day({ date }: { date: string }) {
  const navigate = useNavigate()
  const range = { from: date, to: date }
  const days = useQuery(queries.days(range))
  const log = useQuery(queries.dailyLog(date))
  const workouts = useQuery(queries.workouts(range))
  const photos = useQuery(photosQuery)
  const done = finishedOn(workouts.data ?? [], date)
  // With two workouts, the one that has a photo.
  const pictured = done.find((workout) => photos.data?.[String(workout.id)]) ?? done[0]
  const id = String(pictured?.id)
  const photo = useQuery({
    ...photoQuery(id, photos.data?.[id]),
    enabled: workouts.data !== undefined && photos.data !== undefined,
  })
  const [chosen, setChosen] = useState<DayLook | null>(null)
  const share = useMutation({
    mutationFn: async ({ action, card, look }: { action: 'share' | 'saveToGallery'; card: DayCard; look: DayLook }) => {
      const canvas = document.createElement('canvas')
      drawDay(canvas, cardScale, card, look, photo.data ?? null)
      await sendCard(action, canvas, look === 'sticker' ? 'png' : 'jpeg')
    },
    onSuccess: (_, { action }) => {
      if (action === 'saveToGallery') toast.success('Saved to your gallery.')
    },
  })

  const failed = [days, log, workouts, photos, photo].find((query) => query.isError)
  if (failed) return <ErrorState error={failed.error} retry={() => void failed.refetch()} />
  const day = days.data?.[0]
  if (!day || log.data === undefined || photo.data === undefined) return <Loading label="Preparing your day" />

  const card = dayCard(day, log.data, done)
  const look = chosen ?? (photo.data ? daySide(card, photo.data.box, photo.data.faces) : 'paper')
  const today = date === localDate()
  const name = dateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' })
  const send = (action: 'share' | 'saveToGallery') => share.mutate({ action, card, look })
  return (
    <div className="phone-page share-page">
      <header className="logger-bar">
        <Button variant="ghost" className="icon-button" aria-label="Close" onClick={() => void navigate(-1)}>
          <X size={24} aria-hidden="true" />
        </Button>
        <h1>Share {today ? 'today' : name}</h1>
      </header>
      <div className={look === 'sticker' ? 'card-preview cut-out' : 'card-preview'}>
        <Preview
          card={card}
          look={look}
          photo={photo.data}
          label={[
            name,
            card.title,
            card.detail,
            ...card.stats.map(({ label, value }) => `${label.toLowerCase()} ${value}`),
          ]
            .filter(Boolean)
            .join(', ')}
        />
      </div>
      <div className="text-side" role="group" aria-label="Card style">
        {looks
          .filter(({ value }) => photo.data || value === 'paper' || value === 'sticker')
          .map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={value === look} onClick={() => setChosen(value)}>
              {label}
            </button>
          ))}
      </div>
      {look === 'sticker' && <p className="muted small save-note">Save it, then add it over a photo in your story</p>}
      {card.missing.length > 0 && (
        <p className="muted small save-note">Not recorded, so not shown: {card.missing.join(', ')}</p>
      )}
      {share.error && (
        <p role="alert" className="field-error">
          {share.error.message}
        </p>
      )}
      <div className="share-actions">
        {pictured && (
          <Button asChild>
            <Link to={`/training/workouts/${id}?camera=day`}>
              <Camera size={20} aria-hidden="true" />
              {photo.data ? 'Change photo' : 'Add photo'}
            </Link>
          </Button>
        )}
        <Button disabled={share.isPending} onClick={() => send('saveToGallery')}>
          <Download size={20} aria-hidden="true" />
          Save to gallery
        </Button>
        <Button
          variant="primary"
          className={pictured ? 'share-wide' : undefined}
          disabled={share.isPending}
          onClick={() => send('share')}
        >
          <Share2 size={20} aria-hidden="true" />
          Share
        </Button>
      </div>
    </div>
  )
}

export function ShareDay() {
  const { date = '' } = useParams()
  return isDate(date) && date <= localDate() ? <Day key={date} date={date} /> : <NotFound />
}
