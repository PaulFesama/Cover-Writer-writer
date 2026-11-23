# Cover Letter Writer

A mobile-first private cover letter workspace with local PDF export, optional
Supabase vacancies and Pro licenses, and an authenticated administrator dashboard.

## Run & Operate

- Run the managed `artifacts/cover-letter-writer: web` workflow for the app.
- `pnpm --filter @workspace/cover-letter-writer run typecheck` — app static check.
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- The writer needs no backend configuration. See `artifacts/cover-letter-writer/SETUP.md`
  for the four optional `VITE_*` Supabase/AdSense values and admin setup.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- App: React, Vite, Tailwind CSS, React Router.
- Connected features: Supabase JS client, Supabase Auth and RLS.
- PDF: lazy-loaded jsPDF with vector text; no screenshot renderer.
- The scaffold API server and Replit database are not used by this product.

## Where things live

- `artifacts/cover-letter-writer/src/pages/Writer.tsx` — writer and editor state.
- `artifacts/cover-letter-writer/src/pages/Admin.tsx` — lazy-loaded administration.
- `artifacts/cover-letter-writer/src/lib/` — document layout, PDF, Supabase calls.
- `artifacts/cover-letter-writer/public/supabase-setup.sql` — external Supabase schema.
- `artifacts/cover-letter-writer/SETUP.md` — configuration and operational limitations.

## Architecture decisions

- Letter content must remain in browser RAM, never database/storage/logs/network.
- Supabase is the user-requested external backend; publishing does not migrate it.
- Pro identity uses a random verified token, not invasive hardware fingerprinting.
- Ads are opt-in in an opaque-origin sandbox; never loosen isolation for ad fill.
- Proprietary Arial fonts are not redistributed; exact embedding requires licensed files.

## Product

- `/`: structured letter editing, formatting, snippets, placeholder highlighting,
  A4/Letter preview, page-fit indicator, local vector PDF, and optional job drawer.
- `/admin`: Supabase Auth sign-in, aggregate monitoring, license and vacancy management.
- Without configuration, connected features explicitly show unavailable states.

## User preferences

- Keep the app lightweight and mobile-first. Use Arial with fixed document sizes:
  11px body/header and 14px bold subject. Do not introduce heavy rich-text libraries.

## Gotchas

- Vite embeds `VITE_*` values at build time: restart/rebuild after configuration changes.
- Use only the Supabase anon/publishable key in browser configuration, never service-role.
- Clearing browser storage changes the license identity; an admin must reset its binding.
- Exact Arial export needs the four licensed TTF files listed in SETUP.md.
- Anonymous counters are estimates; public launch needs abuse and consent configuration.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
