# LOUDERMAN

Responsive artist portfolio and private release manager. The public site presents the artist, featured release, searchable music catalogue, release-type filters, continuous playback queue and contact details. The private dashboard lets an approved administrator upload audio and cover art, edit release details, publish or unpublish tracks, replace media and delete releases.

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

## Vercel deployment\n\nThe project is connected to the `main` branch of the `Tajudeeen/LOUDERMAN` GitHub repository. Vercel builds with `npm run build` and publishes the Vite `dist` directory. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under Project Settings → Environment Variables for Production, Preview and Development, then redeploy. These are the public client credentials protected by Supabase RLS. Never add the service-role key.\n\n## Before launch
Replace the placeholder biography, location, booking email, social links and artwork with approved brand information. Update the contact email in `src/App.tsx`. Add streaming-platform links when supplied.

## Build
```bash
npm run build
```

## Status
Portfolio and release-management foundation is implemented. The frontend can deploy without Supabase, but live releases, playback and administrator operations remain inactive until the Supabase project is configured and its public client credentials are added to Vercel. Artist-specific content and contact details still need approval.