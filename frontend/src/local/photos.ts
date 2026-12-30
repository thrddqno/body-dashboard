import { Capacitor, registerPlugin } from '@capacitor/core'
import { queryOptions } from '@tanstack/react-query'
import { coverCard, type Box } from './card'

type SharedImage = { data: string; type: 'jpeg' | 'png' }
const Photos = registerPlugin<{
  list(): Promise<{ photos: { id: string; path: string; modified: number }[] }>
  save(photo: { id: string; data: string }): Promise<void>
  remove(photo: { id: string }): Promise<void>
  copy(photo: { id: string; to: string }): Promise<void>
  faces(photo: { id: string }): Promise<{ faces: Box[] }>
  share(card: SharedImage): Promise<void>
  saveToGallery(card: SharedImage): Promise<void>
}>('Photos')

/** Workout IDs and dates with a photo, and where to load it. A workout created here keeps its ID after syncing. */
export async function listPhotos(): Promise<Record<string, string>> {
  const { photos } = await Photos.list()
  return Object.fromEntries(
    photos.map(({ id, path, modified }) => [id, `${Capacitor.convertFileSrc(path)}?v=${modified}`]),
  )
}
export const photosQuery = queryOptions({ queryKey: ['phone', 'photos'], queryFn: listPhotos })

/** A landscape photo this long still fills the height of a card. */
const longestEdge = 2560

type Picture = { source: CanvasImageSource; width: number; height: number }

export async function openPicture(file: File): Promise<Picture> {
  const source = await createImageBitmap(file).catch(() => {
    throw new Error('This photo could not be opened. Try a JPEG or PNG photo.')
  })
  return { source, width: source.width, height: source.height }
}

/** Draws the picture again, which leaves out its location and other metadata, and keeps only that. */
export async function savePhoto(id: string, { source, width, height }: Picture) {
  const scale = Math.min(1, longestEdge / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height)
  await Photos.save({ id, data: await base64(await toBlob(canvas)) })
}

const toBlob = (canvas: HTMLCanvasElement, type: SharedImage['type'] = 'jpeg') =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The image could not be prepared.'))),
      `image/${type}`,
      0.9,
    ),
  )

const base64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1]!)
    reader.onerror = () => reject(new Error('The image could not be read.'))
    reader.readAsDataURL(blob)
  })

export const removePhoto = (id: string) => Photos.remove({ id })
/** Does nothing for a workout without a photo. */
export const copyPhoto = (id: string, to: string) => Photos.copy({ id, to })
export const findFaces = async (id: string) => (await Photos.faces({ id })).faces
export const sendCard = async (
  action: 'share' | 'saveToGallery',
  canvas: HTMLCanvasElement,
  type: SharedImage['type'],
) => Photos[action]({ data: await base64(await toBlob(canvas, type)), type })

/** The photo ready to draw on a card, or null without one. */
export const photoQuery = (id: string, url?: string) =>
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
export type Photo = { image: HTMLImageElement; faces: Box[]; box: Box } | null
