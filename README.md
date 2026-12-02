# LOUDERMAN

Responsive artist portfolio and private release manager. The public site presents the artist, featured release, discography and contact details. The private dashboard lets an approved administrator upload audio and cover art, edit release details, publish or unpublish tracks, replace media and delete releases.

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

## Release manager
Open the lock icon in the site header and sign in. Admins can upload releases, cover art, edit metadata, replace media, feature releases, publish/unpublish and delete releases. Audio uploads are limited to 50 MB and artwork to 10 MB by the included bucket configuration. Change the limits and MIME types in Supabase if needed.

## Before launch
Replace the placeholder biography, location, booking email, social links and artwork with approved brand information. Update the contact email in `src/App.tsx`. Add streaming-platform links when supplied.

## Build
```bash
npm run build
```

## Status
Initial portfolio and release-management foundation. Artist-specific content, Supabase credentials and production deployment configuration remain to be added.