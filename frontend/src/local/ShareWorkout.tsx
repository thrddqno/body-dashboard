import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Camera,
  Download,
  Grid2x2X,
  ImageIcon,
  Share2,
  SwitchCamera,
  Trash2,
  Trophy,
  X,
} from 'lucide-react'
import type { ChangeEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { Workout } from '../api/contracts'
import { queries } from '../api/queries'
import { ErrorState, Loading } from '../components/shared'
import { Button } from '../components/ui'
import { dateLabel, durationText, formatValue, workoutType } from '../utils/format'
import {
  chooseSide,
  coverCard,
  drawCard,
  drawSticker,
  setLabel,
  usesPhoto,
  type Box,
  type Card,
  type Side,
  type Style,
} from './card'
import { muscleHeat } from '../features/exercises/muscles'
import { liftedQuery } from './lifted'
import { cardScale } from './pen'
import { findFaces, openPicture, photosQuery, removePhoto, savePhoto, sendCard } from './photos'
import { CardDots, Cards, ShareScreen, stickerHint } from './ShareScreen'
import { heaviestSet, newRecords, numberInWeek, workoutVolume } from './rules'

const shortDay = (date: string) => dateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' })

/** Reads the workouts the phone has, so records are right offline too. */
function useCard(workout: Workout) {
  const all = useQuery(queries.workouts())
  const volumeKg = workoutVolume(workout)
  const lifted = useQuery(liftedQuery(volumeKg, workout.date))
  if (!all.data || lifted.isPending) return { all, card: null, unknown: [] }
  const exercises = [...workout.exercises].sort((a, b) => a.orderIndex - b.orderIndex)
  const names = [...new Set(exercises.map((exercise) => exercise.exerciseName))]
  const { heat, unknown } = muscleHeat(exercises)
  const card: Card = {
    type: workout.workoutType,
    date: workout.date,
    volumeKg,
    sets: exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0),
    best: names.flatMap((name) => heaviestSet([workout], name) ?? []),
    records: newRecords(all.data, workout),
    durationMinutes: workout.durationMinutes,
    numberInWeek: numberInWeek(all.data, workout),
    heat,
    // Without its picture there is just no such card.
    lifted: lifted.data ?? null,
  }
  return { all, card, unknown }
}

function useSavePhoto(id: string) {
  const cache = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: async (picture: Parameters<typeof savePhoto>[1]) => {
      await savePhoto(id, picture)
      await cache.invalidateQueries({ queryKey: photosQuery.queryKey })
    },
    // Back from the cards returns to the workout, not to the camera.
    onSuccess: () => navigate('?share', { replace: true }),
  })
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

const facingKey = 'body-dashboard-camera'

/** The camera runs in the page, so no other app gets the photo and nothing is left in the gallery. */
function PhotoCamera({ id }: { id: string }) {
  const navigate = useNavigate()
  const video = useRef<HTMLVideoElement>(null)
  const [facing, setFacing] = useState(() => localStorage.getItem(facingKey) ?? 'user')
  const [visible, setVisible] = useState(!document.hidden)
  const [ready, setReady] = useState(false)
  const [problem, setProblem] = useState('')
  const save = useSavePhoto(id)
  const choose = useMutation({ mutationFn: openPicture, onSuccess: (picture) => save.mutate(picture) })
  const busy = save.isPending || choose.isPending

  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  // The camera is on only while this screen is.
  useEffect(() => {
    if (!visible) return
    let stream: MediaStream | undefined
    let left = false
    const stop = () => stream?.getTracks().forEach((track) => track.stop())
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then((opened) => {
        stream = opened
        if (left) stop()
        else {
          setProblem('')
          video.current!.srcObject = opened
        }
      })
      .catch((error: DOMException) => {
        if (left) return
        setProblem(
          error.name === 'NotAllowedError'
            ? 'The camera is not allowed. Allow it for Body Dashboard in Android settings, or choose a photo from your gallery.'
            : 'The camera could not start. You can choose a photo from your gallery.',
        )
      })
    return () => {
      left = true
      setReady(false)
      stop()
    }
  }, [facing, visible])

  const flip = () => {
    const next = facing === 'user' ? 'environment' : 'user'
    localStorage.setItem(facingKey, next)
    setFacing(next)
  }
  const take = () => {
    const source = video.current!
    save.mutate({ source, width: source.videoWidth, height: source.videoHeight })
  }
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) choose.mutate(file)
  }
  const error = choose.error?.message ?? save.error?.message ?? problem
  return (
    <div className="photo-camera">
      <h1 className="sr-only">Add photo</h1>
      <video
        ref={video}
        className={`${facing === 'user' ? 'mirrored' : ''} ${ready ? '' : 'starting'}`}
        autoPlay
        muted
        playsInline
        aria-label="Camera preview"
        onPlaying={() => setReady(true)}
      />
      <button type="button" className="camera-button camera-close" aria-label="Close" onClick={() => void navigate(-1)}>
        <X size={26} aria-hidden="true" />
      </button>
      {error && (
        <p role="alert" className="camera-problem">
          {error}
        </p>
      )}
      <div className="camera-controls">
        <label className="camera-button camera-gallery">
          <ImageIcon size={26} aria-hidden="true" />
          <span className="sr-only">Choose from gallery</span>
          <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={pick} />
        </label>
        <button
          type="button"
          className="shutter"
          aria-label={busy ? 'Saving photo' : 'Take photo'}
          disabled={!ready || busy}
          onClick={take}
        />
        <button type="button" className="camera-button" aria-label="Switch camera" disabled={busy} onClick={flip}>
          <SwitchCamera size={26} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

const photoQuery = (id: string, url?: string) =>
  queryOptions({
    queryKey: ['phone', 'photo', id, url],
    // Keeps only the photo on screen in memory.
    gcTime: 0,
    queryFn: async (): Promise<Photo> => {
      if (!url) return null
      const image = new Image()
      image.src = url
      await image.decode()
      // Without faces the text goes at the bottom.
      const faces = await findFaces(id).catch(() => [])
      return { image, faces, box: coverCard(image.naturalWidth, image.naturalHeight, faces) }
    },
  })
type Photo = { image: HTMLImageElement; faces: Box[]; box: Box } | null

const styles: { value: Style; label: string }[] = [
  { value: 'stats', label: 'Stats' },
  { value: 'record', label: 'Record' },
  { value: 'muscles', label: 'Muscles' },
  { value: 'list', label: 'List' },
  { value: 'lifted', label: 'I lifted' },
  { value: 'plain', label: 'No photo' },
]

function CardCanvas(props: { card: Card; look: Style; side: Side; photo: Photo; sticker: boolean }) {
  const { card, look, side, photo, sticker } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => drawCard(canvas.current!, 3, look, side, card, photo, sticker))
  return <canvas ref={canvas} aria-hidden="true" className={sticker ? 'cut-out' : undefined} />
}

function Share(props: { workout: Workout; card: Card; unknown: string[]; url?: string }) {
  const { workout, card, unknown, url } = props
  const photo = useQuery(photoQuery(String(workout.id), url))
  const [chosen, setChosen] = useState<Style | null>(null)
  const [picked, setPicked] = useState<Side | null>(null)
  const [cutOut, setCutOut] = useState(false)
  const share = useMutation({
    mutationFn: async (action: 'share' | 'saveToGallery') => {
      const canvas = document.createElement('canvas')
      const sticker = cutOut && look !== 'plain'
      if (sticker) drawSticker(canvas, cardScale, look, card)
      else drawCard(canvas, cardScale, look, sideOf(look), card, photo.data ?? null)
      await sendCard(action, canvas, sticker ? 'png' : 'jpeg')
    },
    onSuccess: (_, action) => {
      if (action === 'saveToGallery') toast.success('Saved to your gallery.')
    },
  })
  if (photo.isPending) return <ShareScreen title="Share workout" children={<Loading label="Preparing cards" />} />
  if (photo.isError)
    return (
      <ShareScreen title="Share workout">
        <ErrorState error={photo.error} retry={() => void photo.refetch()} />
      </ShareScreen>
    )
  const { data } = photo
  const available = styles.filter(
    ({ value }) =>
      (value !== 'record' || card.records.length > 0) &&
      (value !== 'muscles' || Object.keys(card.heat).length > 0) &&
      (value !== 'lifted' || card.lifted),
  )
  // Without a photo, the card made for that comes first.
  if (!data) available.unshift(available.pop()!)
  const index = Math.max(
    0,
    available.findIndex(({ value }) => value === chosen),
  )
  const { value: look, label } = available[index]!
  const sideOf = (style: Style): Side =>
    picked ?? (data && usesPhoto(style) ? chooseSide(style, data.box, data.faces) : 'bottom')
  const sticker = cutOut && look !== 'plain'
  const movable = usesPhoto(look) && !sticker
  const other = sideOf(look) === 'top' ? 'bottom' : 'top'
  return (
    <ShareScreen
      title="Share workout"
      error={share.error}
      pending={share.isPending}
      onShare={() => share.mutate('share')}
      tools={
        <>
          <Link className="share-tool" to="?camera" replace>
            <Camera size={22} aria-hidden="true" />
            {data ? 'Change photo' : 'Add photo'}
          </Link>
          <button type="button" className="share-tool" disabled={!movable} onClick={() => setPicked(other)}>
            {other === 'top' ? <ArrowUpToLine size={22} aria-hidden /> : <ArrowDownToLine size={22} aria-hidden />}
            {other === 'top' ? 'Text up' : 'Text down'}
          </button>
          <button
            type="button"
            className="share-tool"
            aria-pressed={sticker}
            disabled={look === 'plain'}
            onClick={() => setCutOut(!cutOut)}
          >
            <Grid2x2X size={22} aria-hidden="true" />
            No background
          </button>
          <button
            type="button"
            className="share-tool"
            disabled={share.isPending}
            onClick={() => share.mutate('saveToGallery')}
          >
            <Download size={22} aria-hidden="true" />
            Save
          </button>
        </>
      }
    >
      <Cards
        index={index}
        onIndex={(next) => setChosen(available[next]!.value)}
        names={available.map(({ label: name }) => `${name} card`)}
      >
        {(at) => {
          const { value } = available[at]!
          return (
            <CardCanvas
              card={card}
              look={value}
              side={sideOf(value)}
              photo={data}
              sticker={cutOut && value !== 'plain'}
            />
          )
        }}
      </Cards>
      <div className="share-note">
        <strong aria-live="polite">{label}</strong>
        <CardDots index={index} count={available.length} />
        {sticker && <span>{stickerHint}</span>}
        {look === 'muscles' && unknown.length > 0 && <span>Not shown, muscles unknown: {unknown.join(', ')}</span>}
      </div>
    </ShareScreen>
  )
}

export default function ShareWorkout({ workout, step }: { workout: Workout; step: 'done' | 'camera' | 'share' }) {
  const { all, card, unknown } = useCard(workout)
  const photos = useQuery(photosQuery)
  const id = String(workout.id)
  if (step === 'camera') return <PhotoCamera id={id} />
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
