# Kahf Greens Site Survey Form

A mobile-friendly internal site-visit survey for recording client details,
pre-visit requirements, on-site checklists, measurements, photos, voice notes,
timestamped notes, and BOQ quantities.

## Features

- Supabase email/password authentication
- Team-wide visit records with search and status filtering
- Auto-saving client, survey, checklist, measurement, and BOQ data
- Private photo and voice-note storage
- Timestamped visit notes
- Copyable visit summary
- Responsive layout for phones and desktops
- Vercel static hosting configuration

## Setup

1. Create a free Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL Editor.
3. Create team users in Supabase Authentication and disable public sign-up.
4. Copy the Supabase project URL and anon public key into `config.js`.
5. Deploy the folder with Vercel or another static host.

See [README-DEPLOY.md](README-DEPLOY.md) for the complete setup guide.

## Local preview

Serve the project directory with any static HTTP server:

```powershell
python -m http.server 8080
```

Open `http://localhost:8080` in a browser.

## Security

- Never add the Supabase `service_role` key to this frontend.
- Supabase Row Level Security requires authenticated team users.
- Keep the `visit-media` storage bucket private.
- Remove team users promptly when they leave.
