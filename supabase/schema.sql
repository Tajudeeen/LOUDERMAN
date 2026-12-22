-- LOUDERMAN database setup. Run in the Supabase SQL Editor.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  audio_path text not null,
  artwork_path text,
  release_type text not null default 'Single',
  collection_title text,
  play_count bigint not null default 0,
  release_date date,
  is_featured boolean not null default false,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists tracks_published_created_idx on public.tracks (is_published, created_at desc);

alter table public.profiles enable row level security;
alter table public.tracks enable row level security;
create or replace function public.is_louderman_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and is_admin = true); $$;
drop policy if exists "Admins can read their profile" on public.profiles;
create policy "Admins can read their profile" on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists "Public can read published tracks" on public.tracks;
create policy "Public can read published tracks" on public.tracks for select to anon, authenticated using (is_published = true or public.is_louderman_admin());
drop policy if exists "Admins can insert tracks" on public.tracks;
create policy "Admins can insert tracks" on public.tracks for insert to authenticated with check (public.is_louderman_admin());
drop policy if exists "Admins can update tracks" on public.tracks;
create policy "Admins can update tracks" on public.tracks for update to authenticated using (public.is_louderman_admin()) with check (public.is_louderman_admin());
drop policy if exists "Admins can delete tracks" on public.tracks;
create policy "Admins can delete tracks" on public.tracks for delete to authenticated using (public.is_louderman_admin());
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
('music', 'music', false, 52428800, array['audio/mpeg','audio/mp4','audio/aac','audio/wav','audio/x-wav','audio/ogg','audio/flac','audio/x-m4a']),
('artwork', 'artwork', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "Public can listen to music" on storage.objects;
drop policy if exists "Admins can upload LOUDERMAN media" on storage.objects;
create policy "Admins can upload LOUDERMAN media" on storage.objects for insert to authenticated with check (bucket_id in ('music', 'artwork') and public.is_louderman_admin());
drop policy if exists "Admins can update LOUDERMAN media" on storage.objects;
create policy "Admins can update LOUDERMAN media" on storage.objects for update to authenticated using (bucket_id in ('music', 'artwork') and public.is_louderman_admin()) with check (bucket_id in ('music', 'artwork') and public.is_louderman_admin());
drop policy if exists "Admins can delete LOUDERMAN media" on storage.objects;
create policy "Admins can delete LOUDERMAN media" on storage.objects for delete to authenticated using (bucket_id in ('music', 'artwork') and public.is_louderman_admin());
-- After creating the artist's Auth user, promote it with:
-- insert into public.profiles (id, is_admin) values ('AUTH-USER-UUID', true)
-- on conflict (id) do update set is_admin = true;

-- Public playback counter. The function only increments published tracks.
alter table public.tracks add column if not exists collection_title text;
alter table public.tracks add column if not exists play_count bigint not null default 0;

create or replace function public.increment_track_play_count(p_track_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.tracks
  set play_count = play_count + 1
  where id = p_track_id and is_published = true;
$$;

revoke all on function public.increment_track_play_count(uuid) from public;
grant execute on function public.increment_track_play_count(uuid) to anon, authenticated;

create table if not exists public.artworks (
 id uuid primary key default gen_random_uuid(),
 title text not null check (length(trim(title)) > 0),
 description text,
 medium text,
 year integer check (year between 1000 and 9999),
 artwork_path text not null unique,
 is_published boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.artworks enable row level security;
grant select on public.tracks, public.artworks to anon, authenticated;
grant insert,update,delete on public.tracks,public.artworks to authenticated;
grant select on public.profiles to authenticated;
drop policy if exists "Published art" on public.artworks;
create policy "Published art" on public.artworks for select to anon,authenticated using (is_published);
drop policy if exists "Manage art" on public.artworks;
create policy "Manage art" on public.artworks for all to authenticated
 using (public.is_louderman_admin()) with check (public.is_louderman_admin());

-- Private buckets. Only published files and the artist's own studio can issue signed links.
drop policy if exists "Read portfolio media" on storage.objects;
create policy "Read portfolio media" on storage.objects for select to anon,authenticated using (
 bucket_id in ('music','artwork') and (
 public.is_louderman_admin() or
 (bucket_id='music' and exists(select 1 from public.tracks t where t.is_published and t.audio_path=objects.name)) or
 (bucket_id='artwork' and (
 exists(select 1 from public.tracks t where t.is_published and t.artwork_path=objects.name) or
 exists(select 1 from public.artworks a where a.is_published and a.artwork_path=objects.name)))
 ));
