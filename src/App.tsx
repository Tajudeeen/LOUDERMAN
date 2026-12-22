import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ArrowUp,
  Pause,
  Play,
  Disc3,
  SkipBack,
  SkipForward,
  Shuffle,
  Share2,
  X,
  LockKeyhole,
  ArrowRight,
  ArrowLeft,
  AudioLines,
  Maximize2,
  Images,
  Search,
} from 'lucide-react'
import {
  supabase,
  readLibrary,
  type Track,
  type Art,
  type Media,
  type Table,
} from './lib/supabase'
import { Studio, Modal, types } from './Studio'

const time = (n: number) =>
  Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0')
const linked = new URLSearchParams(location.search).get('track')
function Mark() {
  return (
    <a href="#home" className="brand">
      <AudioLines strokeWidth={3} />
      LOUDERMAN
    </a>
  )
}
function Vinyl({ spinning, cover }: { spinning: boolean; cover?: string }) {
  return (
    <div className="poster" aria-hidden="true">
      <div className="sleeve">
        <span>LOUDERMAN</span>
        <div className="stripes" />
        <small>LM — 01</small>
      </div>
      <div className={'vinyl' + (spinning ? ' spinning' : '')}>
        <div
          className="label"
          style={cover ? { backgroundImage: 'url(' + cover + ')' } : {}}
        >
          {!cover && (
            <>
              <b>LOUDERMAN</b>
              <AudioLines />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
export default function App() {
  const [tracks, setTracks] = useState<Track[]>([])
  const [arts, setArts] = useState<Art[]>([])
  const [media, setMedia] = useState<Media>({})
  const [loading, wait] = useState(true)
  const [errors, setErrors] = useState({ tracks: '', artworks: '' })
  const [version, refresh] = useState(0)
  const reload = () => refresh((v) => v + 1)
  const [admin, setAdmin] = useState(false)
  const [signedIn, sign] = useState(false)
  const [studio, open] = useState(false)
  const [view, show] = useState('')
  const [query, search] = useState('')
  const [filter, choose] = useState('All')
  const [collection, group] = useState('')
  const [id, select] = useState(linked || '')
  const [playing, setPlaying] = useState(false)
  const [shuffle, mix] = useState(false)
  const [notice, tell] = useState('')
  const [elapsed, tick] = useState(0)
  const [duration, length] = useState(0)
  const player = useRef<HTMLAudioElement>(null)
  const request = useRef(0)
  const currentPath = useRef('')
  const songs = tracks.filter((t) => t.is_published)
  const works = arts.filter((a) => a.is_published)
  const active = songs.find((t) => t.id === id)
  const featured = songs.find((t) => t.is_featured) || songs[0]
  const focus = works.find((a) => a.id === view)
  const albums = [
    ...new Set(
      songs
        .filter((t) => ['EP', 'Album'].includes(t.release_type))
        .map((t) => t.collection_title)
        .filter((t): t is string => !!t),
    ),
  ]
  const visible = songs.filter(
    (t) =>
      (!collection || t.collection_title === collection) &&
      (filter === 'All' || filter === t.release_type) &&
      [t.title, t.collection_title, t.description]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const cover = (t?: Track) =>
    t?.artwork_path ? media[t.artwork_path] : undefined
  useEffect(() => {
    if (!supabase) return
    let seq = 0
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      const token = ++seq
      sign(!!session)
      if (!session) {
        setAdmin(false)
        setArts([])
        setTracks([])
        reload()
        return
      }
      void supabase!
        .from('profiles')
        .select('is_admin')
        .eq('id', session.user.id)
        .single()
        .then(({ data }) => {
          if (seq === token) setAdmin(!!data?.is_admin)
        })
    })
    return () => {
      seq++
      data.subscription.unsubscribe()
    }
  }, [])
  useEffect(() => {
    if (!supabase) {
      wait(false)
      return
    }
    let live = true
    async function load() {
      const results = await Promise.allSettled([
        readLibrary('tracks', admin),
        readLibrary('artworks', admin),
      ])
      if (!live) return
      const [music, art] = results
      setTracks(
        music.status === 'fulfilled' ? (music.value.items as Track[]) : [],
      )
      setArts(art.status === 'fulfilled' ? (art.value.items as Art[]) : [])
      setMedia(
        Object.assign(
          {},
          ...results.map((r) =>
            r.status === 'fulfilled' ? r.value.media : {},
          ),
        ),
      )
      setErrors({
        tracks: music.status === 'rejected' ? 'Could not load music.' : '',
        artworks: art.status === 'rejected' ? 'Could not load artworks.' : '',
      })
      wait(false)
    }
    void load()
    const timer = setInterval(load, 3000000)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [admin, version])
  function stop() {
    request.current++
    currentPath.current = ''
    player.current?.pause()
    player.current?.removeAttribute('src')
    player.current?.load()
    select('')
    setPlaying(false)
    tick(0)
    length(0)
  }
  useEffect(() => {
    if (
      !loading &&
      id &&
      (!active ||
        (currentPath.current && currentPath.current !== active.audio_path))
    )
      stop()
  }, [active?.audio_path, loading, id])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => tell(''), 4000)
    return () => clearTimeout(timer)
  }, [notice])
  async function play(t: Track, restart = false) {
    const el = player.current!
    const token = ++request.current
    if (!restart && active === t && !el.paused) {
      el.pause()
      return
    }
    try {
      if (t.audio_path !== currentPath.current || el.error || restart) {
        el.pause()
        select(t.id)
        tick(0)
        length(0)
        currentPath.current = ''
        const { data, error } = await supabase!.storage
          .from('music')
          .createSignedUrl(t.audio_path, 14400)
        if (token !== request.current) return
        if (error) throw error
        el.src = data.signedUrl
        currentPath.current = t.audio_path
        await el.play()
        if (token === request.current)
          void supabase!
            .rpc('increment_track_play_count', { p_track_id: t.id })
            .then(() => {})
      } else await el.play()
    } catch {
      if (token === request.current) {
        setPlaying(false)
        tell('Playback failed. Tap play to retry.')
      }
    }
  }
  function step(dir: number) {
    if (!active) return
    const queue = collection && visible.includes(active) ? visible : songs
    const offset =
      shuffle && dir > 0 && queue.length > 1
        ? 1 + Math.floor(Math.random() * (queue.length - 1))
        : dir
    void play(
      queue[(queue.indexOf(active) + offset + queue.length) % queue.length],
      true,
    )
  }
  async function share(t: Track) {
    const url = location.origin + location.pathname + '?track=' + t.id
    try {
      if (navigator.share)
        await navigator.share({ title: t.title + ' · LOUDERMAN', url })
      else {
        await navigator.clipboard.writeText(url)
        tell('Track link copied.')
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') tell('Could not share track.')
    }
  }
  function icon(t: Track) {
    return active === t && playing ? (
      <Pause size={17} fill="currentColor" />
    ) : (
      <Play size={17} fill="currentColor" />
    )
  }
  function empty(key: Table) {
    return (
      <div className="empty">
        {key === 'tracks' ? <AudioLines /> : <Images />}
        {loading ? (
          'Loading…'
        ) : errors[key] ? (
          <>
            {errors[key]}
            <button onClick={reload}>Retry</button>
          </>
        ) : key === 'tracks' ? (
          'The first release is coming soon.'
        ) : (
          'The first artwork is coming soon.'
        )}
        {admin && <button onClick={() => open(true)}>Open studio</button>}
      </div>
    )
  }
  const move = (n: number) =>
    show(works[(works.indexOf(focus!) + n + works.length) % works.length].id)
  return (
    <div id="home" className={active ? 'with-player' : ''}>
      <header>
        <Mark />
        <nav>
          <a href="#music">Music</a>
          <a href="#art">Artwork</a>
          <a href="#about">About</a>
        </nav>
        <a href="#contact" className="contact">
          Get in touch <ArrowUpRight size={17} />
        </a>
      </header>
      <main>
        <section className="hero">
          <div className="copy">
            <small>
              <i /> Independent artist
            </small>
            <h1>LOUDERMAN</h1>
            <p>Music &amp; visual art.</p>
            <div className="actions">
              {featured ? (
                <button className="primary" onClick={() => play(featured)}>
                  {icon(featured)}
                  {playing && active === featured ? 'Pause' : 'Listen now'}
                </button>
              ) : (
                <a className="primary" href="#music">
                  <Play size={15} fill="currentColor" />
                  Explore music
                </a>
              )}
              <a className="outline" href="#art">
                View artwork <ArrowUpRight size={17} />
              </a>
            </div>
          </div>
          <Vinyl spinning={playing} cover={cover(active || featured)} />
        </section>
        <section id="music" className="block">
          <div className="heading">
            <h2>Music</h2>
            <small>01 / Discography</small>
          </div>
          {featured ? (
            <>
              <div className="feature">
                <button
                  className="cover"
                  onClick={() => play(featured)}
                  aria-label="Toggle featured track"
                >
                  {cover(featured) ? (
                    <img src={cover(featured)} alt="" />
                  ) : (
                    <Disc3 />
                  )}
                </button>
                <div>
                  <small>Featured {featured.release_type}</small>
                  <h3>{featured.title}</h3>
                  {featured.description && <p>{featured.description}</p>}
                </div>
                <button
                  className="round"
                  onClick={() => play(featured)}
                  aria-label="Play or pause featured release"
                >
                  {icon(featured)}
                </button>
              </div>
              <div className="filters">
                <label>
                  <Search size={17} />
                  <input
                    type="search"
                    placeholder="Search music"
                    aria-label="Search music"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <select
                  aria-label="Release type"
                  value={filter}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="All">All types</option>
                  {types.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                {!!albums.length && (
                  <select
                    aria-label="Collection"
                    value={collection}
                    onChange={(e) => {
                      group(e.target.value)
                      choose('All')
                    }}
                  >
                    <option value="">Albums &amp; EPs</option>
                    {albums.map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                )}
              </div>
              {visible.map((t) => (
                <div className="row" key={t.id}>
                  {cover(t) ? <img src={cover(t)} alt="" /> : <Disc3 />}
                  <div>
                    <b>{t.title}</b>
                    <small>
                      {[
                        t.collection_title,
                        t.release_type,
                        t.release_date?.slice(0, 4),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </div>
                  <button
                    aria-label={'Share ' + t.title}
                    onClick={() => share(t)}
                  >
                    <Share2 size={17} />
                  </button>
                  <button
                    aria-label={
                      (active === t && playing ? 'Pause ' : 'Play ') + t.title
                    }
                    onClick={() => play(t)}
                  >
                    {icon(t)}
                  </button>
                </div>
              ))}
              {!visible.length && (
                <button
                  onClick={() => {
                    search('')
                    group('')
                    choose('All')
                  }}
                >
                  No matches. Clear filters
                </button>
              )}
            </>
          ) : (
            empty('tracks')
          )}
        </section>
        <section id="art" className="block">
          <div className="heading">
            <h2>Artwork</h2>
            <small>02 / Gallery</small>
          </div>
          {works.length ? (
            <div className="grid">
              {works.map((a) => (
                <button key={a.id} onClick={() => show(a.id)}>
                  <div>
                    <img
                      loading="lazy"
                      src={media[a.artwork_path]}
                      alt={a.title}
                    />
                    <Maximize2 />
                  </div>
                  <b>{a.title}</b>
                  <small>
                    {[a.medium, a.year].filter(Boolean).join(' · ')}
                  </small>
                </button>
              ))}
            </div>
          ) : (
            empty('artworks')
          )}
        </section>
        <section className="block" id="about">
          <div className="heading">
            <h2>About</h2>
            <small>03 / Artist</small>
          </div>
          <p>
            LOUDERMAN is an independent musician and visual artist. This is the
            collection of his recordings, cover art and standalone pieces.
          </p>
          <a
            id="contact"
            className="primary"
            href="mailto:booking@louderman.com"
          >
            Bookings &amp; collaborations <ArrowUpRight size={18} />
          </a>
        </section>
      </main>
      <footer>
        <Mark />
        <button onClick={() => open(true)}>
          <LockKeyhole size={15} />
          Artist studio
        </button>
        <a href="#home" aria-label="Back to top">
          <ArrowUp />
        </a>
      </footer>
      <audio
        ref={player}
        onTimeUpdate={(e) => tick(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) =>
          length(
            Number.isFinite(e.currentTarget.duration)
              ? e.currentTarget.duration
              : 0,
          )
        }
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          if (songs.length > 1) step(1)
          else setPlaying(false)
        }}
      />
      {active && (
        <aside>
          <div className="controls">
            <b>{active.title}</b>
            <button
              aria-label="Shuffle"
              aria-pressed={shuffle}
              onClick={() => mix(!shuffle)}
            >
              <Shuffle />
            </button>
            <button aria-label="Previous" onClick={() => step(-1)}>
              <SkipBack />
            </button>
            <button
              className="round"
              onClick={() => play(active)}
              aria-label="Play or pause"
            >
              {icon(active)}
            </button>
            <button aria-label="Next" onClick={() => step(1)}>
              <SkipForward />
            </button>
            <button aria-label="Share track" onClick={() => share(active)}>
              <Share2 />
            </button>
            <button aria-label="Close player" onClick={stop}>
              <X />
            </button>
          </div>
          <div className="progress">
            {time(elapsed)}
            <input
              type="range"
              aria-label="Seek"
              step=".1"
              value={Math.min(elapsed, duration)}
              max={duration}
              disabled={!duration}
              onChange={(e) =>
                (player.current!.currentTime = Number(e.target.value))
              }
            />
            {time(duration)}
          </div>
        </aside>
      )}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
      {studio && (
        <Studio
          {...{
            admin,
            signedIn,
            tracks,
            artworks: arts,
            media,
            reload,
            errors,
          }}
          close={() => open(false)}
        />
      )}
      {focus && (
        <Modal label={focus.title} close={() => show('')}>
          <div
            className="viewer"
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') move(1)
              if (e.key === 'ArrowLeft') move(-1)
            }}
          >
            <img src={media[focus.artwork_path]} alt={focus.title} />
            <div className="heading">
              <h3>{focus.title}</h3>
              {works.length > 1 && (
                <div className="tabs">
                  <button
                    aria-label="Previous artwork"
                    onClick={() => move(-1)}
                  >
                    <ArrowLeft />
                  </button>
                  <button aria-label="Next artwork" onClick={() => move(1)}>
                    <ArrowRight />
                  </button>
                </div>
              )}
            </div>
            <small>
              {[focus.medium, focus.year].filter(Boolean).join(' · ')}
            </small>
            <p>{focus.description}</p>
          </div>
        </Modal>
      )}
    </div>
  )
}
