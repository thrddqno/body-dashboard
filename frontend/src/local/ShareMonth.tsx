import { useMutation, useQuery } from '@tanstack/react-query'
import { Download, Share2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { queries } from '../api/queries'
import { Empty, ErrorState, Loading, NotFound } from '../components/shared'
import { Button } from '../components/ui'
import { exercisesQuery } from '../features/exercises/catalog'
import { muscleHeat } from '../features/exercises/muscles'
import { monthRange } from '../features/training-year/squares'
import { dateLabel, isDate } from '../utils/format'
import { cardScale } from './card'
import { drawMonth, type MonthCard } from './monthCard'
import { sendCard } from './photos'

function Preview({ card, sticker, label }: { card: MonthCard; sticker: boolean; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => drawMonth(canvas.current!, 3, card, sticker), [card, sticker])
  return <canvas ref={canvas} role="img" aria-label={label} />
}

function Month({ month }: { month: string }) {
  const navigate = useNavigate()
  const range = monthRange(month)
  const training = useQuery(queries.trainingDays(range))
  const workouts = useQuery(queries.workouts(range))
  const catalog = useQuery(exercisesQuery)
  const [sticker, setSticker] = useState(false)
  const share = useMutation({
    mutationFn: async ({ action, card }: { action: 'share' | 'saveToGallery'; card: MonthCard }) => {
      const canvas = document.createElement('canvas')
      drawMonth(canvas, cardScale, card, sticker)
      await sendCard(action, canvas, sticker ? 'png' : 'jpeg')
    },
    onSuccess: (_, { action }) => {
      if (action === 'saveToGallery') toast.success('Saved to your gallery.')
    },
  })
  const failed = [training, workouts].find((query) => query.isError)
  if (failed) return <ErrorState error={failed.error} retry={() => void failed.refetch()} />
  if (!training.data || !workouts.data || catalog.isPending) return <Loading label="Preparing your month" />
  const done = workouts.data.filter((workout) => workout.status === 'COMPLETED')
  const card: MonthCard = {
    month,
    days: training.data.days,
    heat: muscleHeat(done.flatMap((workout) => workout.exercises)).heat,
  }
  const name = dateLabel(range.from, { month: 'long', year: 'numeric' })
  return (
    <div className="phone-page share-page">
      <header className="logger-bar">
        <Button variant="ghost" className="icon-button" aria-label="Close" onClick={() => void navigate(-1)}>
          <X size={24} aria-hidden="true" />
        </Button>
        <h1>Share {name}</h1>
      </header>
      {card.days.length === 0 ? (
        <Empty message={`No training logged in ${name}.`} />
      ) : (
        <>
          <div className={sticker ? 'card-preview cut-out' : 'card-preview'}>
            <Preview card={card} sticker={sticker} label={`Training days in ${name}`} />
          </div>
          <div className="text-side" role="group" aria-label="Background">
            <button type="button" aria-pressed={!sticker} onClick={() => setSticker(false)}>
              Paper
            </button>
            <button type="button" aria-pressed={sticker} onClick={() => setSticker(true)}>
              No background
            </button>
          </div>
          {sticker && <p className="muted small save-note">Save it, then add it over a photo in your story</p>}
          {share.error && (
            <p role="alert" className="field-error">
              {share.error.message}
            </p>
          )}
          <div className="share-actions">
            <Button disabled={share.isPending} onClick={() => share.mutate({ action: 'saveToGallery', card })}>
              <Download size={20} aria-hidden="true" />
              Save to gallery
            </Button>
            <Button
              variant="primary"
              disabled={share.isPending}
              onClick={() => share.mutate({ action: 'share', card })}
            >
              <Share2 size={20} aria-hidden="true" />
              Share
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

export function ShareMonth() {
  const { month = '' } = useParams()
  return isDate(`${month}-01`) ? <Month month={month} /> : <NotFound />
}
