import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUpRight, Disc3, Music2, Play, Pause, Plus, LogOut, Pencil, Trash2, Upload, X, LockKeyhole, Share2, Shuffle } from 'lucide-react'
import { isSupabaseConfigured, supabase, type Track } from './lib/supabase'

const audioUrl = (path: string) => supabase!.storage.from('music').getPublicUrl(path).data.publicUrl
const imageUrl = (path: string | null) => path ? supabase!.storage.from('artwork').getPublicUrl(path).data.publicUrl : ''
const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

export default function App() {
  const [tracks, setTracks] = useState<Track[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTrack, setActiveTrack] = useState<Track | null>(null)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [searchTerm, setSearchTerm] = useState('')
  const [releaseFilter, setReleaseFilter] = useState('All')
  const [selectedCollection, setSelectedCollection] = useState<string | null>(null)
  const [shuffle, setShuffle] = useState(false)
  const [shareMessage, setShareMessage] = useState('')
  const [adminOpen, setAdminOpen] = useState(false)
  const [session, setSession] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<Track | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState({ title: '', description: '', release_type: 'Single', collection_title: '', release_date: '', is_featured: false, is_published: true })
  const [audio, setAudio] = useState<File | null>(null)
  const [artwork, setArtwork] = useState<File | null>(null)
  const audioRef = useRef<HTMLAudioElement>(null)

  const loadTracks = async () => {
    if (!supabase) { setLoading(false); return }
    const query = supabase.from('tracks').select('*').order('created_at', { ascending: false })
    const { data } = isAdmin ? await query : await query.eq('is_published', true)
    const loaded = (data ?? []) as Track[]
    setTracks(loaded)
    const linkedTrack = new URLSearchParams(window.location.search).get('track')
    if (linkedTrack) setActiveTrack(current => current ?? loaded.find(track => track.id === linkedTrack) ?? null)
    setLoading(false)
  }

  useEffect(() => {
    void loadTracks()
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(Boolean(data.session)))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, current) => {
      setSession(Boolean(current))
      if (!current) { setIsAdmin(false); return }
      void supabase!.from('profiles').select('is_admin').eq('id', current.user.id).single()
        .then(({ data }) => setIsAdmin(Boolean(data?.is_admin)))
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => { void loadTracks() }, [isAdmin])

  useEffect(() => {
    if (!activeTrack || !audioRef.current) return
    audioRef.current.src = audioUrl(activeTrack.audio_path)
    audioRef.current.currentTime = 0
    setCurrentTime(0)
    setDuration(0)
    if (playing) void audioRef.current.play().catch(() => setPlaying(false))
  }, [activeTrack])

  const publishedTracks = useMemo(() => tracks.filter(t => t.is_published), [tracks])
  const filteredTracks = useMemo(() => publishedTracks.filter(t => (releaseFilter === 'All' || t.release_type === releaseFilter) && (t.title + ' ' + (t.description ?? '')).toLowerCase().includes(searchTerm.toLowerCase())), [publishedTracks, releaseFilter, searchTerm])
  const featured = useMemo(() => publishedTracks.find(t => t.is_featured) ?? publishedTracks[0], [publishedTracks])
  const collections = useMemo(() => { const groups = new Map<string, Track[]>(); publishedTracks.filter(t => (t.release_type === 'Album' || t.release_type === 'EP') && t.collection_title?.trim()).forEach(t => { const key = t.collection_title!.trim(); groups.set(key, [...(groups.get(key) ?? []), t]) }); return [...groups.entries()].map(([title, items]) => ({ title, tracks: items })) }, [publishedTracks])
  const selectedCollectionTracks = collections.find(c => c.title === selectedCollection)?.tracks ?? []
  const playAdjacent = (direction: number) => {
    if (!activeTrack || !publishedTracks.length) return
    const index = publishedTracks.findIndex(t => t.id === activeTrack.id)
    const next = shuffle && direction > 0 && publishedTracks.length > 1 ? publishedTracks.filter(track => track.id !== activeTrack.id)[Math.floor(Math.random() * (publishedTracks.length - 1))] : publishedTracks[(index + direction + publishedTracks.length) % publishedTracks.length]
    setActiveTrack(next)
    setPlaying(true)
    void supabase?.rpc('increment_track_play_count', { p_track_id: next.id })
  }
  const playTrack = (track: Track) => {
    if (activeTrack?.id === track.id) {
      if (playing) { audioRef.current?.pause(); setPlaying(false) }
      else {
        if (audioRef.current && duration > 0 && audioRef.current.currentTime >= duration) audioRef.current.currentTime = 0
        void audioRef.current?.play().catch(() => setPlaying(false))
        setPlaying(true)
      }
    } else { setActiveTrack(track); setPlaying(true); void supabase?.rpc('increment_track_play_count', { p_track_id: track.id }) }
  }

  const shareTrack = async (track: Track) => {
    const url = window.location.origin + window.location.pathname + '?track=' + track.id
    try {
      if (navigator.share) await navigator.share({ title: track.title + ' · LOUDERMAN', text: 'Listen to ' + track.title + ' by LOUDERMAN', url })
      else { await navigator.clipboard.writeText(url); setShareMessage('TRACK LINK COPIED') }
    } catch (error) { if (error instanceof Error && error.name !== 'AbortError') setShareMessage('COULD NOT SHARE THIS TRACK') }
  }

  const login = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setLoginError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setLoginError(error.message)
    setBusy(false)
  }

  const logout = async () => { await supabase?.auth.signOut(); setAdminOpen(false) }
  const openNew = () => {
    setFormOpen(true)
    setEditing(null); setForm({ title: '', description: '', release_type: 'Single', collection_title: '', release_date: '', is_featured: false, is_published: true })
    setAudio(null); setArtwork(null)
  }
  const openEdit = (track: Track) => {
    setFormOpen(true)
    setEditing(track); setForm({ title: track.title, description: track.description ?? '', release_type: track.release_type, collection_title: track.collection_title ?? '', release_date: track.release_date ?? '', is_featured: track.is_featured, is_published: track.is_published })
    setAudio(null); setArtwork(null)
  }
  const saveTrack = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    if (!editing && !audio) return alert('Choose an audio file for this release.')
    setBusy(true)
    const newlyUploaded: { bucket: 'music' | 'artwork'; path: string }[] = []
    try {
      let audioPath = editing?.audio_path ?? ''
      let artworkPath = editing?.artwork_path ?? null
      if (audio) {
        const path = crypto.randomUUID() + '-' + audio.name.replace(/[^a-zA-Z0-9._-]/g, '-')
        const { error } = await supabase.storage.from('music').upload(path, audio)
        if (error) throw error
        newlyUploaded.push({ bucket: 'music', path })
        audioPath = path
      }
      if (artwork) {
        const path = crypto.randomUUID() + '-' + artwork.name.replace(/[^a-zA-Z0-9._-]/g, '-')
        const { error } = await supabase.storage.from('artwork').upload(path, artwork)
        if (error) throw error
        newlyUploaded.push({ bucket: 'artwork', path })
        artworkPath = path
      }
      const payload = { ...form, description: form.description || null, collection_title: form.collection_title || null, release_date: form.release_date || null, audio_path: audioPath, artwork_path: artworkPath }
      const result = editing
        ? await supabase.from('tracks').update(payload).eq('id', editing.id)
        : await supabase.from('tracks').insert(payload)
      if (result.error) throw result.error

      if (editing) {
        const obsoleteAudio = audio && editing.audio_path !== audioPath ? [editing.audio_path] : []
        const obsoleteArtwork = artwork && editing.artwork_path && editing.artwork_path !== artworkPath ? [editing.artwork_path] : []
        if (obsoleteAudio.length) {
          const { error } = await supabase.storage.from('music').remove(obsoleteAudio)
          if (error) console.warn('Old audio cleanup failed:', error.message)
        }
        if (obsoleteArtwork.length) {
          const { error } = await supabase.storage.from('artwork').remove(obsoleteArtwork)
          if (error) console.warn('Old artwork cleanup failed:', error.message)
        }
      }

      await loadTracks()
      setEditing(null)
      setFormOpen(false)
      setAudio(null)
      setArtwork(null)
      setForm({ title: '', description: '', release_type: 'Single', collection_title: '', release_date: '', is_featured: false, is_published: true })
    } catch (error) {
      await Promise.all(newlyUploaded.map(file => supabase!.storage.from(file.bucket).remove([file.path])))
      alert(error instanceof Error ? error.message : 'Could not save release.')
    } finally {
      setBusy(false)
    }
  }

  const deleteTrack = async (track: Track) => {
    if (!supabase || !confirm('Permanently delete this release and its uploaded media?')) return
    const { error } = await supabase.from('tracks').delete().eq('id', track.id)
    if (error) {
      alert(error.message)
      return
    }
    const cleanup = await Promise.all([
      supabase.storage.from('music').remove([track.audio_path]),
      track.artwork_path ? supabase.storage.from('artwork').remove([track.artwork_path]) : Promise.resolve({ error: null }),
    ])
    const cleanupFailed = cleanup.some(result => result.error)
    await loadTracks()
    if (activeTrack?.id === track.id) {
      audioRef.current?.pause()
      setActiveTrack(null)
      setPlaying(false)
    }
    if (cleanupFailed) alert('The release was deleted, but one or more media files could not be removed from storage.')
  }

  return <div className="site-shell">
    <header className="topbar">
      <a className="wordmark" href="#home">LOUDERMAN<span>®</span></a>
      <nav><a href="#music">MUSIC</a><a href="#about">ABOUT</a><a href="#contact">CONTACT</a></nav>
      <button className="icon-button admin-trigger" onClick={() => setAdminOpen(true)} aria-label="Open artist dashboard"><LockKeyhole size={17}/></button>
    </header>
    <main>
      <section className="hero" id="home">
        <div className="hero-copy">
          <p className="eyebrow"><span className="live-dot"/> INDEPENDENT ARTIST <span className="eyebrow-divider">/</span> OFFICIAL WEBSITE</p>
          <p className="hero-kicker">WELCOME TO THE WORLD OF</p>
          <h1>LOUDER<span>MAN.</span></h1>
          <p className="hero-note">Music for the moments that stay with you. Discover the sound, explore the releases, and get closer to the artist.</p>
          <div className="hero-actions"><a className="hero-primary" href="#music">Explore the music <ArrowDown size={16}/></a><a className="hero-secondary" href="#about">Discover the artist <ArrowUpRight size={15}/></a></div>
          <div className="hero-meta"><span>INDEPENDENT SOUND</span><span>ABUJA, NIGERIA</span></div>
        </div>
        <div className="hero-art">
          <div className="hero-art-frame">
            {featured?.artwork_path ? <img src={imageUrl(featured.artwork_path)} alt={featured.title + ' cover artwork'}/> : <div className="hero-art-placeholder"><Disc3 size={92}/><span>LOUDERMAN</span><small>THE SOUND STARTS HERE</small></div>}
            <div className="hero-art-overlay"><span>FEATURED RELEASE</span><strong>{featured?.title ?? 'THE SOUND IS YOURS'}</strong></div>
          </div>
          <span className="hero-art-index">01 <i/> FEATURED ARTIST</span>
        </div>
      </section>
      <section className="music-section section-pad" id="music">
        <div className="section-head"><div><p className="eyebrow">01 / THE SOUND</p><h2>THE LATEST<br/><em>RELEASES.</em></h2></div><p className="section-aside">Every track has a story.<br/>Press play and find yours.</p></div>
        {featured && <div className="featured-release"><div className="featured-cover">{featured.artwork_path ? <img src={imageUrl(featured.artwork_path)} alt={featured.title}/> : <div className="cover-placeholder"><Disc3 size={74}/><span>LOUDERMAN</span></div>}<span className="cover-label">FEATURED RELEASE</span></div><div className="featured-info"><p className="eyebrow">FEATURED / {featured.release_type.toUpperCase()}</p><h3>{featured.title}</h3><p>{featured.description || 'A new chapter in sound.'}</p><button className="play-button" onClick={() => playTrack(featured)}>{activeTrack?.id === featured.id && playing ? <Pause size={17}/> : <Play size={17} fill="currentColor"/>} {activeTrack?.id === featured.id && playing ? 'PAUSE TRACK' : 'PLAY TRACK'}</button></div></div>}
        {collections.length > 0 && <section className="collections-block">
          <div className="release-heading"><div><h3>ALBUMS & EPs</h3><span>{collections.length} COLLECTIONS</span></div></div>
          <div className="collection-grid">{collections.map(collection => <button className="collection-card" key={collection.title} onClick={() => setSelectedCollection(selectedCollection === collection.title ? null : collection.title)}><div className="collection-art">{collection.tracks[0]?.artwork_path ? <img src={imageUrl(collection.tracks[0].artwork_path)} alt="" /> : <Disc3/>}</div><strong>{collection.title}</strong><span>{collection.tracks.length} TRACKS</span></button>)}</div>
          {selectedCollection && <div className="collection-detail"><h3>{selectedCollection}</h3>{selectedCollectionTracks.map((track, index) => <article className="track-row" key={track.id}><span className="track-number">{index + 1}</span><div className="track-thumb">{track.artwork_path ? <img src={imageUrl(track.artwork_path)} alt="" /> : <Disc3/>}</div><div className="track-meta"><h4>{track.title}</h4><p>{track.release_type}</p></div><button className="track-play" onClick={() => playTrack(track)}><Play/></button></article>)}</div>}
        </section>}
        <div className="release-heading"><div><h3>ALL RELEASES</h3><span>{String(publishedTracks.length).padStart(2, '0')} TRACKS</span></div><input className="music-search" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Search tracks..." aria-label="Search tracks" /></div><div className="filter-chips">{['All', 'Single', 'EP', 'Album', 'Mixtape', 'Feature'].map(type => <button key={type} className={releaseFilter === type ? 'active' : ''} onClick={() => setReleaseFilter(type)}>{type}</button>)}</div>
        {loading ? <p className="empty-state">Loading releases...</p> : filteredTracks.length ? <div className="track-list">{filteredTracks.map((track, index) => <article className="track-row" key={track.id}><span className="track-number">{String(index + 1).padStart(2, '0')}</span><div className="track-thumb">{track.artwork_path ? <img src={imageUrl(track.artwork_path)} alt=""/> : <Disc3/>}</div><div className="track-meta"><h4>{track.title}</h4><p>{track.release_type} {track.release_date ? '· ' + new Date(track.release_date).getFullYear() : ''}</p></div><button className="track-play" onClick={() => playTrack(track)} aria-label={'Play ' + track.title}>{activeTrack?.id === track.id && playing ? <Pause/> : <Play/>}</button><span className="track-arrow"><ArrowUpRight size={17}/></span></article>)}</div> : <div className="empty-state"><Music2 size={28}/><p>New sounds are on the way.</p><span>Check back soon for the first release.</span></div>}
      </section>
      <section className="about-section section-pad" id="about"><p className="eyebrow">02 / THE ARTIST</p><div className="about-grid"><h2>MORE THAN<br/>A <em> SOUND.</em></h2><div><p className="about-lead">LOUDERMAN is a name built for the music, the moments, and everything in between.</p><p className="about-copy">This is where the story will live. The influences, the journey, the work, and the sound. Artist details and biography will be added as the brand takes shape.</p><a className="text-link" href="#contact">CONNECT WITH LOUDERMAN <ArrowUpRight size={15}/></a></div></div></section>
      <section className="contact-section section-pad" id="contact"><p className="eyebrow">03 / MAKE CONTACT</p><h2>LET'S MAKE<br/><em>SOMETHING LOUD.</em></h2><a className="contact-link" href="mailto:booking@louderman.com">BOOKING & ENQUIRIES <ArrowUpRight size={19}/></a><div className="contact-foot"><span>FOR BOOKINGS, FEATURES & COLLABORATIONS</span><span>LOUDERMAN © 2026</span></div></section>
    </main>
    <footer><a className="wordmark" href="#home">LOUDERMAN<span>®</span></a><span>INDEPENDENT SOUND, UNMISTAKABLE PRESENCE.</span><a href="#home">BACK TO TOP ↑</a></footer>
    <audio ref={audioRef} onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime ?? 0)} onLoadedMetadata={() => setDuration(audioRef.current?.duration ?? 0)} onEnded={() => { if (activeTrack && publishedTracks.length > 1) playAdjacent(1); else setPlaying(false) }} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)}/>
    {activeTrack && <div className={playing ? "mini-player is-playing" : "mini-player"}><div className="mini-player-main"><div className="mini-art">{activeTrack.artwork_path ? <img src={imageUrl(activeTrack.artwork_path)} alt=""/> : <Disc3/>}</div><div className="mini-meta"><strong>{activeTrack.title}</strong><span>LOUDERMAN</span></div><button className={shuffle ? "shuffle-active" : ""} onClick={() => setShuffle(value => !value)} aria-label={shuffle ? "Disable shuffle" : "Enable shuffle"}><Shuffle/></button><button onClick={() => playAdjacent(-1)} aria-label="Previous track"><ArrowDown className="previous-track"/></button><button onClick={() => playTrack(activeTrack)} aria-label={playing ? "Pause track" : "Play track"}>{playing ? <Pause/> : <Play/>}</button><button onClick={() => playAdjacent(1)} aria-label="Next track"><ArrowDown className="next-track"/></button><button onClick={() => void shareTrack(activeTrack)} aria-label="Share current track"><Share2/></button><button className="mini-close" onClick={() => { audioRef.current?.pause(); setActiveTrack(null); setPlaying(false); setCurrentTime(0); setDuration(0) }} aria-label="Close player"><X/></button></div>{shareMessage && <span className="share-status">{shareMessage}</span>}<div className="mini-progress"><span>{formatTime(currentTime)}</span><input type="range" min="0" max={duration || 0} step="0.1" value={Math.min(currentTime, duration || 0)} onChange={e => { const next = Number(e.target.value); if (audioRef.current) audioRef.current.currentTime = next; setCurrentTime(next) }} disabled={!duration} aria-label="Seek through track"/><span>{formatTime(duration)}</span></div></div>}
    {adminOpen && <div className="modal-backdrop" onClick={() => setAdminOpen(false)}><section className="admin-panel" onClick={e => e.stopPropagation()}>
      <div className="admin-header"><div><p className="eyebrow">LOUDERMAN / STUDIO</p><h2>ARTIST <em>DESK.</em></h2></div><button className="icon-button" onClick={() => setAdminOpen(false)}><X/></button></div>
      {!isSupabaseConfigured ? <div className="admin-message"><LockKeyhole/><h3>Dashboard setup required</h3><p>Connect a Supabase project and add the environment keys to activate secure artist management. Setup steps are in the README.</p></div> : !session || !isAdmin ? <form className="login-form" onSubmit={login}><p className="eyebrow">PRIVATE ACCESS</p><label>EMAIL<input type="email" value={email} onChange={e => setEmail(e.target.value)} required/></label><label>PASSWORD<input type="password" value={password} onChange={e => setPassword(e.target.value)} required/></label>{loginError && <p className="form-error">{loginError}</p>}<button className="solid-button" disabled={busy}>{busy ? 'SIGNING IN...' : 'SIGN IN TO DASHBOARD'}</button><p className="hint">Access is limited to the artist administrator account.</p></form> : <div className="dashboard"><div className="dashboard-bar"><span>RELEASE MANAGER</span><button className="text-link" onClick={logout}>SIGN OUT <LogOut size={14}/></button></div>
        <button className="solid-button add-release" onClick={openNew}><Plus size={17}/> ADD NEW RELEASE</button>
        <div className="admin-track-list">{tracks.map(track => <div className="admin-track" key={track.id}><div className="admin-track-info"><strong>{track.title}</strong><span>{track.release_type} / {track.is_published ? 'PUBLISHED' : 'DRAFT'} / {track.play_count ?? 0} PLAYS</span></div><button onClick={() => openEdit(track)} aria-label="Edit release"><Pencil size={16}/></button><button onClick={() => void deleteTrack(track)} aria-label="Delete release"><Trash2 size={16}/></button></div>)}</div>
        {formOpen && <form className="release-form" onSubmit={saveTrack}><div className="form-title"><h3>{editing ? 'EDIT RELEASE' : 'NEW RELEASE'}</h3><button type="button" onClick={() => { setFormOpen(false); setEditing(null); setAudio(null); setArtwork(null); setForm({ title: '', description: '', release_type: 'Single', collection_title: '', release_date: '', is_featured: false, is_published: true }) }}><X size={17}/></button></div>
          <label>TRACK TITLE<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required/></label><label>DESCRIPTION<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}/></label><label>ALBUM / EP TITLE<input value={form.collection_title} onChange={e => setForm({ ...form, collection_title: e.target.value })} placeholder="Use the same title for tracks in one album or EP"/></label><div className="form-two"><label>RELEASE TYPE<select value={form.release_type} onChange={e => setForm({ ...form, release_type: e.target.value })}><option>Single</option><option>EP</option><option>Album</option><option>Mixtape</option><option>Feature</option></select></label><label>RELEASE DATE<input type="date" value={form.release_date} onChange={e => setForm({ ...form, release_date: e.target.value })}/></label></div>
          <label className="file-field"><span><Upload size={15}/> AUDIO FILE {editing ? '(OPTIONAL REPLACEMENT)' : '(REQUIRED)'}</span><input type="file" accept="audio/*" onChange={e => setAudio(e.target.files?.[0] ?? null)}/>{audio && <small>{audio.name}</small>}</label><label className="file-field"><span><Upload size={15}/> COVER ART (OPTIONAL)</span><input type="file" accept="image/*" onChange={e => setArtwork(e.target.files?.[0] ?? null)}/>{artwork && <small>{artwork.name}</small>}</label>
          <div className="toggle-row"><label><input type="checkbox" checked={form.is_featured} onChange={e => setForm({ ...form, is_featured: e.target.checked })}/> FEATURED</label><label><input type="checkbox" checked={form.is_published} onChange={e => setForm({ ...form, is_published: e.target.checked })}/> PUBLISHED</label></div><button className="solid-button" disabled={busy}>{busy ? 'SAVING...' : 'SAVE RELEASE'}</button></form>}
      </div>}
    </section></div>}
  </div>
}