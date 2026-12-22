import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import {
  X,
  LockKeyhole,
  Plus,
  Pencil,
  Trash2,
  LogOut,
  Disc3,
} from 'lucide-react'
import {
  supabase,
  images,
  sounds,
  save,
  removeItem,
  type Item,
  type Table,
  type Media,
} from './lib/supabase'
export const types = ['Single', 'Album', 'EP', 'Mixtape', 'Feature']
export function Modal({
  children,
  close,
  label,
  busy = false,
}: {
  children: ReactNode
  close: () => void
  label: string
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close()
      }}
    >
      <div className="panel">
        <button
          className="close"
          aria-label="Close"
          disabled={busy}
          onClick={close}
        >
          <X />
        </button>
        {children}
      </div>
    </dialog>
  )
}
function Preview({
  file,
  src,
  audio = false,
}: {
  file?: File
  src?: string
  audio?: boolean
}) {
  const [url, set] = useState('')
  useEffect(() => {
    if (!file) {
      set('')
      return
    }
    const object = URL.createObjectURL(file)
    set(object)
    return () => URL.revokeObjectURL(object)
  }, [file])
  return url || src ? (
    audio ? (
      <audio controls src={url || src} />
    ) : (
      <img className="preview" src={url || src} alt="Preview" />
    )
  ) : null
}
export function Studio({
  admin,
  signedIn,
  tracks,
  artworks,
  media,
  reload,
  close,
  errors,
}: {
  admin: boolean
  signedIn: boolean
  tracks: Item[]
  artworks: Item[]
  media: Media
  reload: () => void
  close: () => void
  errors: Record<Table, string>
}) {
  const [table, switchTo] = useState<Table>('tracks')
  const music = table === 'tracks'
  const noun = music ? 'release' : 'artwork'
  const [item, edit] = useState<Item | null | undefined>()
  const title = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (item !== undefined) title.current?.focus()
  }, [item])
  const track = item && 'audio_path' in item ? item : null
  const art = item && 'medium' in item ? item : null
  const [audio, setAudio] = useState<File>()
  const [image, setImage] = useState<File>()
  const [busy, setBusy] = useState(false)
  const [message, tell] = useState('')
  const [src, setSrc] = useState('')
  useEffect(() => {
    let alive = true
    setSrc('')
    if (track)
      void supabase!.storage
        .from('music')
        .createSignedUrl(track.audio_path, 3600)
        .then(({ data }) => {
          if (alive) setSrc(data?.signedUrl || '')
        })
    return () => {
      alive = false
    }
  }, [track?.audio_path])
  function open(value?: Item | null) {
    edit(value)
    setAudio(undefined)
    setImage(undefined)
    tell('')
  }
  async function run(action: () => Promise<void>) {
    setBusy(true)
    tell('')
    try {
      await action()
    } catch (e) {
      tell((e as Error)?.message || 'Something went wrong. Please retry.')
    } finally {
      setBusy(false)
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    void run(async () => {
      if (!admin) {
        const { error } = await supabase!.auth.signInWithPassword({
          email: String(data.get('email')),
          password: String(data.get('password')),
        })
        if (error) throw error
        return
      }
      const warning = await save(table, item ?? null, data, audio, image)
      open()
      reload()
      tell((data.has('published') ? 'Published. ' : 'Draft saved. ') + warning)
    })
  }
  return (
    <Modal close={close} label="Artist studio" busy={busy}>
      <small>LOUDERMAN / PRIVATE</small>
      <h2>Artist studio</h2>
      {!supabase ? (
        <p>
          <LockKeyhole /> Connect Supabase to activate the studio. Setup
          instructions are in the repository README.
        </p>
      ) : !admin ? (
        <form onSubmit={submit}>
          {signedIn ? (
            <>
              <p>
                Checking artist access. If this continues, verify your
                administrator account.
              </p>
              <button
                type="button"
                onClick={() => void supabase!.auth.signOut()}
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </label>
              <button className="primary" disabled={busy}>
                Sign in
              </button>
            </>
          )}
        </form>
      ) : item === undefined ? (
        <fieldset disabled={busy}>
          <div className="tabs">
            {(['tracks', 'artworks'] as const).map((t) => (
              <button
                key={t}
                aria-pressed={table === t}
                onClick={() => {
                  switchTo(t)
                  tell('')
                }}
              >
                {t === 'tracks' ? 'Music' : 'Artworks'}
              </button>
            ))}
            <button
              onClick={() =>
                void run(async () => {
                  const { error } = await supabase!.auth.signOut()
                  if (error) throw error
                  close()
                })
              }
            >
              Sign out <LogOut size={15} />
            </button>
          </div>
          <button className="primary" onClick={() => open(null)}>
            <Plus />
            Add {noun}
          </button>
          {errors[table] && <p>{errors[table]}</p>}
          {(music ? tracks : artworks).map((i) => (
            <div className="row" key={i.id}>
              {i.artwork_path && media[i.artwork_path] ? (
                <img src={media[i.artwork_path]} alt="" />
              ) : (
                <Disc3 />
              )}
              <div>
                <b>{i.title}</b>
                <small>
                  {i.is_published ? 'Published' : 'Draft'}
                  {'play_count' in i ? ' · ' + i.play_count + ' plays' : ''}
                </small>
              </div>
              <button aria-label={'Edit ' + i.title} onClick={() => open(i)}>
                <Pencil size={18} />
              </button>
              <button
                aria-label={'Delete ' + i.title}
                onClick={() => {
                  if (
                    confirm(
                      'Permanently delete “' + i.title + '” and its files?',
                    )
                  )
                    void run(async () => {
                      const warning = await removeItem(table, i)
                      reload()
                      tell('Deleted. ' + warning)
                    })
                }}
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))}
        </fieldset>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <h3>
              {item ? 'Edit' : 'New'} {noun}
            </h3>
            <label>
              Title
              <input
                ref={title}
                name="title"
                required
                defaultValue={item?.title}
              />
            </label>
            {music ? (
              <>
                <div className="pair">
                  <label>
                    Type
                    <select name="type" defaultValue={track?.release_type}>
                      {types.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Release date
                    <input
                      name="date"
                      type="date"
                      defaultValue={track?.release_date || ''}
                    />
                  </label>
                </div>
                <label>
                  Album or EP title
                  <input
                    name="collection"
                    defaultValue={track?.collection_title || ''}
                  />
                </label>
                <label>
                  {item ? 'Replace audio' : 'Audio'} · 50 MB max
                  <input
                    type="file"
                    accept={sounds}
                    required={!item}
                    onChange={(e) => setAudio(e.target.files?.[0])}
                  />
                </label>
                <Preview file={audio} src={src} audio />
              </>
            ) : (
              <div className="pair">
                <label>
                  Medium
                  <input name="medium" defaultValue={art?.medium || ''} />
                </label>
                <label>
                  Year
                  <input
                    type="number"
                    name="year"
                    min="1000"
                    max="9999"
                    defaultValue={art?.year || ''}
                  />
                </label>
              </div>
            )}
            <label>
              {music ? 'Cover (optional)' : item ? 'Replace image' : 'Image'} ·
              JPG, PNG or WebP up to 10 MB
              <input
                type="file"
                accept={images}
                required={!music && !item}
                onChange={(e) => setImage(e.target.files?.[0])}
              />
            </label>
            <Preview
              file={image}
              src={item?.artwork_path ? media[item.artwork_path] : undefined}
            />
            <label>
              Description
              <textarea
                name="description"
                defaultValue={item?.description || ''}
              />
            </label>
            {music && (
              <label>
                <input
                  type="checkbox"
                  name="featured"
                  defaultChecked={track?.is_featured}
                />
                Feature on homepage
              </label>
            )}
            <label>
              <input
                type="checkbox"
                name="published"
                defaultChecked={item?.is_published}
              />
              Publish publicly (leave unchecked for draft)
            </label>
            <div className="tabs">
              <button className="primary">
                {busy ? 'Saving…' : 'Save ' + noun}
              </button>
              <button type="button" onClick={() => open()}>
                Cancel
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </Modal>
  )
}
