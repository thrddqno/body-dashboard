import { useMutation } from '@tanstack/react-query'
import { Download, Grid2x2X, Share2, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../components/ui'
import { cardScale } from './pen'
import { sendCard } from './photos'

export const stickerHint = 'Save it, then add it over a photo in your story'

/** Full screen and always dark, so the picture is the brightest thing on it. */
export function ShareScreen({
  title,
  children,
  tools,
  error,
  pending,
  onShare,
}: {
  title: string
  /** The picture. */
  children: ReactNode
  tools?: ReactNode
  error?: Error | null
  pending?: boolean
  /** Left out when there is nothing to share. */
  onShare?: () => void
}) {
  const navigate = useNavigate()
  return (
    <div className="share-page">
      <header>
        <button type="button" className="share-tool" aria-label="Close" onClick={() => void navigate(-1)}>
          <X size={22} aria-hidden="true" />
        </button>
        <h1>{title}</h1>
      </header>
      {children}
      {tools && <div className="share-tools">{tools}</div>}
      {error && (
        <p role="alert" className="share-note">
          {error.message}
        </p>
      )}
      {onShare && (
        <Button variant="primary" className="share-go" disabled={pending} onClick={onShare}>
          <Share2 size={20} aria-hidden="true" />
          Share
        </Button>
      )}
    </div>
  )
}

/** Swipe between the cards, or tap or focus one to bring it to the middle. */
export function Cards({
  index,
  onIndex,
  names,
  children,
}: {
  index: number
  onIndex: (index: number) => void
  names: string[]
  children: (index: number) => ReactNode
}) {
  const track = useRef<HTMLDivElement>(null)
  const start = useRef(index)
  const show = (to: number, behavior?: ScrollBehavior) => {
    const { children: slides, clientWidth } = track.current!
    const slide = slides[to] as HTMLElement
    track.current!.scrollTo({ left: slide.offsetLeft - (clientWidth - slide.offsetWidth) / 2, behavior })
  }
  // Coming back from the camera, the card that was chosen is still in the middle.
  useLayoutEffect(() => show(start.current), [])
  return (
    <div
      ref={track}
      className="share-cards"
      role="group"
      aria-label="Card style"
      onScroll={({ currentTarget: { scrollLeft, clientWidth, children: slides } }) => {
        const middle = scrollLeft + clientWidth / 2
        const away = [...slides].map((slide) => {
          const { offsetLeft, offsetWidth } = slide as HTMLElement
          return Math.abs(offsetLeft + offsetWidth / 2 - middle)
        })
        const nearest = away.indexOf(Math.min(...away))
        if (nearest !== index) onIndex(nearest)
      }}
    >
      {names.map((name, at) => (
        <button
          key={name}
          type="button"
          aria-label={name}
          aria-pressed={at === index}
          onClick={() => show(at, 'smooth')}
          onFocus={() => show(at)}
        >
          {children(at)}
        </button>
      ))}
    </div>
  )
}

export function CardDots({ index, count }: { index: number; count: number }) {
  return (
    <span className="share-dots" aria-hidden="true">
      {Array.from({ length: count }, (_, at) => (
        <i key={at} className={at === index ? 'on' : undefined} />
      ))}
    </span>
  )
}

export type ShareCard = { name: string; draw: (canvas: HTMLCanvasElement, scale: number, sticker: boolean) => void }

export function Preview({ draw, sticker }: { draw: ShareCard['draw']; sticker: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => draw(canvas.current!, 3, sticker))
  return <canvas ref={canvas} aria-hidden="true" className={sticker ? 'cut-out' : undefined} />
}

/** Cards that need no photo: choose one, with or without its background, then save or share it. */
export function ShareCards({ title, cards }: { title: string; cards: ShareCard[] }) {
  const [index, setIndex] = useState(0)
  const [sticker, setSticker] = useState(false)
  const { name, draw } = cards[index]!
  const share = useMutation({
    mutationFn: async (action: 'share' | 'saveToGallery') => {
      const canvas = document.createElement('canvas')
      draw(canvas, cardScale, sticker)
      await sendCard(action, canvas, sticker ? 'png' : 'jpeg')
    },
    onSuccess: (_, action) => {
      if (action === 'saveToGallery') toast.success('Saved to your gallery.')
    },
  })
  return (
    <ShareScreen
      title={title}
      error={share.error}
      pending={share.isPending}
      onShare={() => share.mutate('share')}
      tools={
        <>
          <button type="button" className="share-tool" aria-pressed={sticker} onClick={() => setSticker(!sticker)}>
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
      <Cards index={index} onIndex={setIndex} names={cards.map((card) => `${card.name} card`)}>
        {(at) => <Preview draw={cards[at]!.draw} sticker={sticker} />}
      </Cards>
      <div className="share-note">
        <strong aria-live="polite">{name}</strong>
        <CardDots index={index} count={cards.length} />
        {sticker && <span>{stickerHint}</span>}
      </div>
    </ShareScreen>
  )
}
