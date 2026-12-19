# Arsenal Account Command Centre

Private analytics and content-planning dashboard for a fan account on X. Unofficial fan tool, not affiliated with Arsenal FC.

Separate from the Engineers Toolkit: own repo, own Supabase project.

## Stack
- React + TypeScript + Vite, installable PWA
- Supabase (auth, Postgres, row level security)
- GitHub Pages hosting via GitHub Actions

## Security model
- Single owner. The first signed-in user calls `claim_ownership()`; after that every table is readable and writable by the owner only (RLS).
- Approvals are enforced by database triggers, not the UI: a draft can only become `approved` if an approval record matches its exact current text, editing approved text resets it to `pending_approval`, and only the server (service role) may set `published`.
- Only the publishable key is used in the browser. Never commit the service_role key or any X credentials.

## Setup
1. Create a Supabase project and apply `supabase/migrations/*.sql`.
2. Copy `.env.example` to `.env` and fill in the URL and publishable key.
3. `npm install && npm run dev`
4. In Supabase Auth settings, set the Site URL to the hosted address and turn off public sign-ups once your owner account exists.

## Deploy (GitHub Pages)
Repo Settings > Pages > Source: GitHub Actions. Repo Settings > Secrets and variables > Actions > Variables: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Push to `main`.

## Roadmap
Phase 3 X connection (server-side, Edge Functions) - Phase 4 analytics - Phase 5 publishing after approval - Phase 6 AI insights - Phase 7 monetisation.
