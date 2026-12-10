import { Capacitor } from '@capacitor/core'
import { Camera, EncodingType, MediaTypeSelection } from '@capacitor/camera'
import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval'
import { uid } from './util'

/**
 * Photos of the user's physical cards. Stored as compact JPEG data URLs under their own
 * IndexedDB keys (not inside the collection JSON) so saving the collection stays fast.
 */
const key = (id: string) => `photo:${id}`
const cache = new Map<string, string>()

export async function loadPhoto(id: string): Promise<string | undefined> {
  if (cache.has(id)) return cache.get(id)
  const v = await idbGet<string>(key(id))
  if (v) cache.set(id, v)
  return v
}

export async function savePhoto(dataUrl: string): Promise<string> {
  const id = uid()
  await idbSet(key(id), dataUrl)
  cache.set(id, dataUrl)
  return id
}

export async function putPhoto(id: string, dataUrl: string) {
  await idbSet(key(id), dataUrl)
  cache.set(id, dataUrl)
}

export async function deletePhoto(id: string) {
  cache.delete(id)
  await idbDel(key(id))
}

/** Downscale any image source to a JPEG data URL (long edge ≤ max px). */
export function downscale(src: string, max = 1400): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onerror = () => reject(new Error('Could not read that photo'))
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * scale)
      c.height = Math.round(img.naturalHeight * scale)
      const ctx = c.getContext('2d')
      if (!ctx) return reject(new Error('Canvas unavailable'))
      ctx.drawImage(img, 0, 0, c.width, c.height)
      resolve(c.toDataURL('image/jpeg', 0.85))
    }
    img.src = src
  })
}

function fileToUrl(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onerror = () => reject(new Error('Could not read that photo'))
    r.onload = () => resolve(r.result as string)
    r.readAsDataURL(f)
  })
}

export async function filesToPhotos(files: FileList | File[]): Promise<string[]> {
  const out: string[] = []
  for (const f of Array.from(files)) {
    if (!f.type.startsWith('image/')) continue
    out.push(await downscale(await fileToUrl(f)))
  }
  return out
}

const cancelled = (e: unknown) => /cancel|no image|dismiss/i.test(String((e as Error)?.message ?? e))

/** Native camera / gallery. Returns [] when the user backs out. Web uses <input type=file>. */
export async function nativeCapture(source: 'camera' | 'gallery'): Promise<string[]> {
  if (!Capacitor.isNativePlatform()) throw new Error('native only')
  try {
    if (source === 'camera') {
      const r = await Camera.takePhoto({ quality: 88, targetWidth: 1600, correctOrientation: true, encodingType: EncodingType.JPEG, editable: 'no', saveToGallery: false })
      return r.webPath ? [await downscale(r.webPath)] : []
    }
    const r = await Camera.chooseFromGallery({ mediaType: MediaTypeSelection.Photo, allowMultipleSelection: true, limit: 6, quality: 88, targetWidth: 1600, correctOrientation: true })
    const out: string[] = []
    for (const m of r.results) if (m.webPath) out.push(await downscale(m.webPath))
    return out
  } catch (e) {
    if (cancelled(e)) return []
    throw e
  }
}
