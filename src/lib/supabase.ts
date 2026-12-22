import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(url && key)
export const supabase = isSupabaseConfigured ? createClient(url, key) : null

export type Track = {
  id: string
  title: string
  description: string | null
  audio_path: string
  artwork_path: string | null
  release_type: string
  collection_title: string | null
  play_count: number
  release_date: string | null
  is_featured: boolean
  is_published: boolean
  created_at: string
}
export type Art = Pick<
  Track,
  'id' | 'title' | 'description' | 'is_published' | 'created_at'
> & {
  artwork_path: string
  medium: string | null
  year: number | null
}
export type Item = Track | Art
export type Table = 'tracks' | 'artworks'
export type Media = Record<string, string>
export const images = 'image/jpeg,image/png,image/webp'
export const sounds =
  'audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/x-wav,audio/ogg,audio/flac,audio/x-m4a'

export async function readLibrary(table: Table, admin: boolean) {
  const query = supabase!
    .from(table)
    .select('*')
    .order('created_at', { ascending: false })
  const { data, error } = await (admin ? query : query.eq('is_published', true))
  if (error) throw error
  const items = data as Item[]
  const media: Media = {}
  const paths = items.flatMap((i) => (i.artwork_path ? [i.artwork_path] : []))
  if (paths.length) {
    const links = await supabase!.storage
      .from('artwork')
      .createSignedUrls(paths, 3600)
    if (links.error) throw links.error
    for (const link of links.data)
      if (link.path && link.signedUrl) media[link.path] = link.signedUrl
  }
  return { items, media }
}

type FileRef = { bucket: 'music' | 'artwork'; path: string }
function files(item: Item): FileRef[] {
  const refs: FileRef[] = []
  if ('audio_path' in item)
    refs.push({ bucket: 'music', path: item.audio_path })
  if (item.artwork_path)
    refs.push({ bucket: 'artwork', path: item.artwork_path })
  return refs
}
async function cleanup(refs: FileRef[]) {
  const results = await Promise.allSettled(
    refs.map((f) => supabase!.storage.from(f.bucket).remove([f.path])),
  )
  return results.some((r) => r.status === 'rejected' || r.value.error)
    ? 'Check Storage for leftover files.'
    : ''
}
export async function removeItem(table: Table, item: Item) {
  const { error } = await supabase!
    .from(table)
    .delete()
    .eq('id', item.id)
    .select('id')
    .single()
  if (error) throw error
  return cleanup(files(item))
}
export async function save(
  table: Table,
  item: Item | null,
  form: FormData,
  audio?: File,
  image?: File,
) {
  const uploaded: FileRef[] = []
  const text = (key: string) => String(form.get(key) ?? '').trim() || null
  if (!text('title')) throw Error('Enter a title.')
  if (
    audio &&
    (!sounds.split(',').includes(audio.type) ||
      !audio.size ||
      audio.size > 52428800)
  )
    throw Error('Choose a supported audio file up to 50 MB.')
  if (
    image &&
    (!images.split(',').includes(image.type) ||
      !image.size ||
      image.size > 10485760)
  )
    throw Error('Choose a JPEG, PNG or WebP up to 10 MB.')
  async function upload(bucket: FileRef['bucket'], file: File) {
    const path =
      crypto.randomUUID() +
      '-' +
      file.name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(-90)
    const { error } = await supabase!.storage.from(bucket).upload(path, file)
    if (error) throw error
    uploaded.push({ bucket, path })
    return path
  }
  let writing = false
  try {
    const payload: Record<string, string | boolean | null | undefined> = {
      title: text('title'),
      description: text('description'),
      is_published: form.has('published'),
      artwork_path: image ? await upload('artwork', image) : item?.artwork_path,
      ...(table === 'tracks'
        ? {
            audio_path: audio
              ? await upload('music', audio)
              : item && 'audio_path' in item
                ? item.audio_path
                : null,
            release_date: text('date'),
            collection_title: text('collection'),
            release_type: text('type'),
            is_featured: form.has('featured'),
          }
        : { medium: text('medium'), year: text('year') }),
    }
    const db = supabase!.from(table)
    writing = true
    const result = await (
      item ? db.update(payload).eq('id', item.id) : db.insert(payload)
    )
      .select('id')
      .single()
    if (result.error) {
      // A lost response may hide a committed write. Never remove possibly live files.
      if (result.status >= 400 && result.status < 500 && result.status !== 406)
        writing = false
      throw result.error
    }
  } catch (error) {
    if (!writing) await cleanup(uploaded)
    throw error
  }
  return cleanup(
    item
      ? files(item).filter((old) =>
          uploaded.some((f) => f.bucket === old.bucket),
        )
      : [],
  )
}
