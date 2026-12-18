# Kahf Greens — Site Visit Survey (Team Version)

**Kahf Greens Site Survey Form** is a private, mobile-friendly team application
for recording complete landscaping site visits. It captures client and property
details, pre-visit requirements, on-site checklists, measurements, photos, voice
notes, timestamped notes, and BOQ quantities. Every visit is securely stored and
auto-saves with its creation and update date and time.

- **Hosting:** Vercel (free static site)
- **Database, login & file storage:** Supabase (free tier)
- **Cost:** AED 0 on free tiers. No paid service is used.

You need about 20 minutes and two free accounts (Supabase + Vercel).
Do the steps in order. Nothing here needs a credit card for the free tiers
as of writing — if a site asks for payment, stop and check you picked the
free plan.

---

## Step 1 — Create the free Supabase project

1. Go to https://supabase.com → **Start your project** → sign up (GitHub or email).
2. **New project**: name it `kahf-site-visits`, choose a strong database
   password (save it somewhere safe — you rarely need it), region: pick the
   one closest to Dubai offered (e.g. Mumbai / Frankfurt), plan: **Free**.
3. Wait ~2 minutes for the project to finish setting up.

## Step 2 — Create the tables (run the schema)

1. In your project: left menu **SQL Editor** → **New query**.
2. Open `supabase/schema.sql` from this folder, copy **all** of it, paste, **Run**.
3. You should see “Success”. This creates the `visits`, `visit_notes` and
   `visit_media` tables, a private `visit-media` storage bucket for photos /
   voice notes, and security rules so **only logged-in team members** can
   read or write anything.

## Step 3 — Create team logins (and close public sign-up)

1. Left menu **Authentication → Users → Add user → Create new user**.
   Create one user per team member (their email + a password you give them).
   Tick **Auto Confirm User** if shown.
2. **Authentication → Providers → Email**: turn **off** “Allow new users to
   sign up”. Now only users you create can log in — nobody else.
3. Never share one login between people if you can avoid it; separate users
   can be removed individually when someone leaves
   (**Authentication → Users → ⋯ → Delete user**).

## Step 4 — Copy your two connection values

1. **Project Settings (gear) → API**.
2. Copy **Project URL** (looks like `https://abcd1234.supabase.co`).
3. Copy the **anon public** key (a long token labelled `anon` / `public`).
4. Open `config.js` in this folder and paste them in:

```js
window.KAHF_CONFIG = {
  SUPABASE_URL: "https://abcd1234.supabase.co",
  SUPABASE_ANON_KEY: "eyJ...your-anon-key..."
};
```

> ⚠️ The anon key is designed to be public in a browser — it only works
> together with a team login because of the security rules from Step 2.
> **Never** paste the `service_role` key anywhere in this folder or share it.
> That key bypasses all security.

## Step 5 — Deploy free on Vercel

Easiest (drag & drop):

1. Go to https://vercel.com → sign up free (GitHub or email).
2. **Add New… → Project → Deploy** — or go to https://vercel.com/new and
   choose the option to deploy a folder / drag and drop.
   - If drag-and-drop is not offered in your account, use the CLI instead:
     install Node.js, then in this folder run `npx vercel --prod` and follow
     the prompts (accept defaults; it is a static site, no build command,
     output directory = this folder).
   - Or put this folder in a GitHub repo and **Import** it in Vercel
     (framework preset: **Other**, no build command).
3. Vercel gives you a free address like
   `https://kahf-site-visit-team.vercel.app`. That is the team link —
   bookmark it on phones. (A custom domain is optional and not needed.)

To update later: change the files, redeploy the same way (or push to GitHub
if you imported from there). Visits data lives in Supabase, so redeploying
the page never deletes visits.

## Step 6 — Test on a phone (2 minutes)

1. Open the Vercel link in the phone browser → log in with a team user.
2. **+ New visit** → type a test client name → watch “✓ Saved” appear
   (auto-save, Dubai date/time shown).
3. Add a photo (camera), record a short voice note, add a note and a
   measurement. Close the tab, reopen — everything is still there.
4. Log in on a second phone/browser with another team user — the same visit
   is visible. Delete the test visit when done.
5. Tip: browser menu → **Add to Home Screen** so it feels like an app.

If the page says “One-time setup needed”, `config.js` still has the
placeholder values — redo Step 4 and redeploy.

---

## Free-tier limits (check current numbers in each dashboard)

- **Supabase free:** limited database size, file storage (photos/voice notes
  count here), monthly bandwidth, and a small number of free projects.
  A free project may **pause after a period of inactivity** — un-pause it in
  the Supabase dashboard; data is kept. Photos are the main storage user:
  ask the team to take needed photos, not hundreds per visit.
- **Vercel free (Hobby):** static hosting with generous bandwidth for a
  small internal tool; intended for personal/small use — if Kahf Greens
  outgrows it, that is the point to review plans.
- Watch usage monthly: Supabase → **Project Settings → Usage**;
  Vercel → project → **Usage**.

## Backup / export (do this monthly)

Free tiers are not a backup. Once a month:

1. Supabase → **Table Editor** → each table (`visits`, `visit_notes`,
   `visit_media`) → export/download as CSV, keep with company files.
2. Photos/voice files: Supabase → **Storage → visit-media** → download
   important visit folders, or keep originals on the phone until the quote
   is won/lost.
3. Keep a copy of this folder (with your filled `config.js`) in Drive.

## Security notes

- Login required for everything; public sign-ups off (Step 3).
- `service_role` key: never in the webpage, never shared on WhatsApp.
- Remove a team user the day they leave.
- Client photos/voice notes are private files; the page opens them with
  temporary signed links only for logged-in users.
- If a password leaks: Supabase → Authentication → Users → reset that user.

## What each file is

| File | Purpose |
|---|---|
| `index.html` | The page team members open |
| `app.js` | App logic: login, auto-save, photos, voice recording |
| `styles.css` | Styling (phone-friendly) |
| `config.js` | Your Supabase URL + anon key (Step 4) |
| `vercel.json` | Static hosting settings for Vercel |
| `supabase/schema.sql` | Database + security setup (Step 2) |

Kahf Greens · Mai Tower, 913 / Office #8, Dubai · WhatsApp +971 56 509 6880 ·
All Dubai communities.
