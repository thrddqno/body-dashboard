import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownToLine, ArrowUpToLine, Camera, Download, Grid2x2X, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { queries } from '../api/queries'
import { ErrorState, Loading, NotFound } from '../components/shared'
import { dateLabel, isDate, localDate } from '../utils/format'
import type { Side } from './card'
import { dayCard, daySide, drawDay, drawSteps, drawTiles, finishedOn, photoIdFor } from './dayCard'
import { cardScale } from './pen'
import { PhotoCamera } from './PhotoCamera'
import { photoQuery, photosQuery, removePhoto, sendCard } from './photos'
import { CardDots, Cards, Preview, ShareScreen, stickerHint, type ShareCard } from './ShareScreen'

function Day({ date }: { date: string }) {
  const navigate = useNavigate()
  const cache = useQueryClient()
  const [search] = useSearchParams()
  const range = { from: date, to: date }
  const days = useQuery(queries.days(range))
  const log = useQuery(queries.dailyLog(date))
  const workouts = useQuery(queries.workouts(range))
  const photos = useQuery(photosQuery)
  const done = finishedOn(workouts.data ?? [], date)
  const id = photoIdFor(date, done, photos.data ?? {})
  const photo = useQuery({
    ...photoQuery(id, photos.data?.[id]),
    enabled: workouts.data !== undefined && photos.data !== undefined,
  })
  const [chosen, setChosen] = useState<string | null>(null)
  const [picked, setPicked] = useState<Side | null>(null)
  const [sticker, setSticker] = useState(false)
  const share = useMutation({
    mutationFn: async ({ action, draw }: { action: 'share' | 'saveToGallery'; draw: ShareCard['draw'] }) => {
      const canvas = document.createElement('canvas')
      draw(canvas, cardScale, sticker)
      await sendCard(action, canvas, sticker ? 'png' : 'jpeg')
    },
    onSuccess: (_, { action }) => {
      if (action === 'saveToGallery') toast.success('Saved to your gallery.')
    },
  })
  const remove = useMutation({
    mutationFn: () => removePhoto(id),
    onSuccess: () => cache.invalidateQueries({ queryKey: photosQuery.queryKey }),
  })

  const name = dateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' })
  const heading = `Share ${date === localDate() ? 'today' : name}`
  const failed = [days, log, workouts, photos, photo].find((query) => query.isError)
  const day = days.data?.[0]
  if (failed || !day || log.data === undefined || photo.data === undefined)
    return (
      <ShareScreen title={heading}>
        {failed ? (
          <ErrorState error={failed.error} retry={() => void failed.refetch()} />
        ) : (
          <Loading label="Preparing your day" />
        )}
      </ShareScreen>
    )
  if (search.has('camera')) return <PhotoCamera id={id} onSaved={() => void navigate(-1)} />

  const card = dayCard(day, log.data, done)
  const picture = photo.data
  const side = picture ? (picked ?? daySide(card, picture.box, picture.faces)) : 'bottom'
  const other = side === 'top' ? 'bottom' : 'top'
  const cards: ShareCard[] = []
  if (picture)
    cards.push({ name: 'Photo', draw: (canvas, scale, clear) => drawDay(canvas, scale, clear, card, side, picture) })
  if (card.mark || card.stats.length > 0)
    cards.push({ name: 'My day', draw: (canvas, scale, clear) => drawTiles(canvas, scale, clear, card, log.data) })
  const logged = log.data
  if (logged?.steps)
    cards.push({ name: 'Steps', draw: (canvas, scale, clear) => drawSteps(canvas, scale, clear, card, logged) })
  cards.push({ name: 'Summary', draw: (canvas, scale, clear) => drawDay(canvas, scale, clear, card, side, null) })
  const index = Math.max(
    0,
    cards.findIndex((item) => item.name === chosen),
  )
  const { name: look, draw } = cards[index]!
  return (
    <ShareScreen
      title={heading}
      error={share.error ?? remove.error}
      pending={share.isPending}
      onShare={() => share.mutate({ action: 'share', draw })}
      tools={
        <>
          <Link className="share-tool" to="?camera">
            <Camera size={22} aria-hidden="true" />
            {picture ? 'Change photo' : 'Add photo'}
          </Link>
          {look === 'Photo' && (
            <button type="button" className="share-tool" disabled={sticker} onClick={() => setPicked(other)}>
              {other === 'top' ? <ArrowUpToLine size={22} aria-hidden /> : <ArrowDownToLine size={22} aria-hidden />}
              {other === 'top' ? 'Text up' : 'Text down'}
            </button>
          )}
          {/* A workout's photo is removed on the workout's own page. */}
          {look === 'Photo' && id === date && (
            <button type="button" className="share-tool" disabled={remove.isPending} onClick={() => remove.mutate()}>
              <Trash2 size={22} aria-hidden="true" />
              Remove photo
            </button>
          )}
          <button type="button" className="share-tool" aria-pressed={sticker} onClick={() => setSticker(!sticker)}>
            <Grid2x2X size={22} aria-hidden="true" />
            No background
          </button>
          <button
            type="button"
            className="share-tool"
            disabled={share.isPending}
            onClick={() => share.mutate({ action: 'saveToGallery', draw })}
          >
            <Download size={22} aria-hidden="true" />
            Save
          </button>
        </>
      }
    >
      {/* A photo adds or removes the first card, so the row starts again. */}
      <Cards
        key={cards.length}
        index={index}
        onIndex={(next) => setChosen(cards[next]!.name)}
        names={cards.map((item) => `${item.name} card`)}
      >
        {(at) => <Preview draw={cards[at]!.draw} sticker={sticker} />}
      </Cards>
      <div className="share-note">
        <strong aria-live="polite">{look}</strong>
        <CardDots index={index} count={cards.length} />
        {sticker ? (
          <span>{stickerHint}</span>
        ) : (
          card.missing.length > 0 && <span>Not recorded, so not shown: {card.missing.join(', ')}</span>
        )}
      </div>
    </ShareScreen>
  )
}

export function ShareDay() {
  const { date = '' } = useParams()
  return isDate(date) && date <= localDate() ? <Day key={date} date={date} /> : <NotFound />
}
