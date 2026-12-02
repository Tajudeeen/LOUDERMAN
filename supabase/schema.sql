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
  release_date date,
  is_featured boolean not null default false,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.tracks enable row level security;
create or replace function public.is_louderman_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and is_admin = true); $$;
create policy "Admins can read their profile" on public.profiles for select to authenticated using (id = auth.uid());
create policy "Public can read published tracks" on public.tracks for select to anon, authenticated using (is_published = true or public.is_louderman_admin());
create policy "Admins can insert tracks" on public.tracks for insert to authenticated with check (public.is_louderman_admin());
create policy "Admins can update tracks" on public.tracks for update to authenticated using (public.is_louderman_admin()) with check (public.is_louderman_admin());
create policy "Admins can delete tracks" on public.tracks for delete to authenticated using (public.is_louderman_admin());
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
('music', 'music', true, 52428800, array['audio/mpeg','audio/mp4','audio/aac','audio/wav','audio/ogg','audio/flac','audio/x-m4a']),
('artwork', 'artwork', true, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy "Public can listen to music" on storage.objects for select to anon, authenticated using (bucket_id in ('music', 'artwork'));
create policy "Admins can upload LOUDERMAN media" on storage.objects for insert to authenticated with check (bucket_id in ('music', 'artwork') and public.is_louderman_admin());
create policy "Admins can update LOUDERMAN media" on storage.objects for update to authenticated using (bucket_id in ('music', 'artwork') and public.is_louderman_admin()) with check (bucket_id in ('music', 'artwork') and public.is_louderman_admin());
create policy "Admins can delete LOUDERMAN media" on storage.objects for delete to authenticated using (bucket_id in ('music', 'artwork') and public.is_louderman_admin());
-- After creating the artist's Auth user, promote it with:
-- insert into public.profiles (id, is_admin) values ('AUTH-USER-UUID', true)
-- on conflict (id) do update set is_admin = true;