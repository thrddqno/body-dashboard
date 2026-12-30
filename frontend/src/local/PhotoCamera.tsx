import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ImageIcon, SwitchCamera, X } from 'lucide-react'
import type { ChangeEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { openPicture, photosQuery, savePhoto } from './photos'

const facingKey = 'body-dashboard-camera'

/** The camera runs in the page, so no other app gets the photo and nothing is left in the gallery. */
export function PhotoCamera({ id, onSaved }: { id: string; onSaved: () => void }) {
  const navigate = useNavigate()
  const cache = useQueryClient()
  const video = useRef<HTMLVideoElement>(null)
  const [facing, setFacing] = useState(() => localStorage.getItem(facingKey) ?? 'user')
  const [visible, setVisible] = useState(!document.hidden)
  const [ready, setReady] = useState(false)
  const [problem, setProblem] = useState('')
  const save = useMutation({
    mutationFn: async (picture: Parameters<typeof savePhoto>[1]) => {
      await savePhoto(id, picture)
      await cache.invalidateQueries({ queryKey: photosQuery.queryKey })
    },
    onSuccess: onSaved,
  })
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
