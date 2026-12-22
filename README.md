# LOUDERMAN

Responsive artist portfolio and private music and artwork studio. The public site presents the artist, featured release, searchable music catalogue, release-type filters, continuous playback queue an artwork gallery and contact details. The private dashboard lets an approved administrator upload audio and cover art, edit release details, publish or unpublish tracks, replace media and delete releases.

## Stack
- React 19 + TypeScript + Vite
- Supabase Auth for administrator sign-in
- Supabase Postgres for release metadata
- Supabase Storage for audio and cover artwork

## Run locally
```bash
npm install
cp .env.example .env.local
npm run dev
```
Add your Supabase project URL and anon/publishable key to `.env.local`:
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```
The portfolio shell can be previewed without Supabase, but release management and playback need a configured project.

## Supabase setup
1. Create a Supabase project.
2. Run the complete `supabase/schema.sql` file in SQL Editor.
3. In Authentication, create the artist's administrator user with an email and password. Disable public sign-ups in Authentication settings.
4. Copy that user's UUID from Authentication.
5. Promote the user by running this SQL with the real UUID:
   ```sql
   insert into public.profiles (id, is_admin)
   values ('AUTH-USER-UUID', true)
   on conflict (id) do update set is_admin = true;
   ```
6. Add the project URL and anon/publishable key to local and hosting environment variables.

Never put the Supabase service-role key in frontend environment variables. This app uses the anon/publishable key with database and storage row-level security.

## Artist studio

Open **Artist studio** in the footer and sign in. Choose **Music** for songs and their covers or **Artworks** for standalone pieces. Upload a file, check its preview, and save. New entries start as drafts. Check **Publish publicly** to list an item. Edit with the pencil to change details, replace files or unpublish. Deleting also removes the associated files from Storage.

- Audio supports MP3, MP4/M4A, AAC, WAV, Ogg and FLAC up to 50 MB. Use MP3 for broad browser support. Images support JPEG, PNG and WebP up to 10 MB.
- Use the same collection title for tracks in an album or EP. The newest published featured track appears first. If none is featured, the newest published track takes its place.
- Listeners can search, filter, seek, shuffle and share a track using its stable `?track=<id>` link. Artwork opens at its original aspect ratio.

## Upgrading an existing site

The new app uses signed media links. The previous app uses public URLs that stop working when the buckets become private. Verify that the music and artwork buckets are dedicated to this portfolio. Back up existing data and check any external embeds before switching.

1. Test the updated app and schema on a staging project. In Vercel set the two public environment variables above, use `npm run build`, and publish `dist`.
2. Deploy the new frontend and run the full updated `supabase/schema.sql` in the project's SQL Editor together during rollout. The SQL keeps existing tracks and profiles, adds artworks, makes both buckets private and replaces the public listing policy. Check for any other permissive Storage policies. Until migration, the gallery cannot load and old public access rules remain in effect.
3. Verify artist access and create one draft of each kind. In a signed-out browser verify neither appears. Publish both, check playback, sharing and the gallery, then unpublish and confirm a fresh anonymous request cannot sign either file. Previously signed image links can last one hour and audio links four hours. Files already downloaded or cached cannot be recalled.
4. Confirm the contact address in src/App.tsx with the artist before launch. The repository's booking@louderman.com is a placeholder.
