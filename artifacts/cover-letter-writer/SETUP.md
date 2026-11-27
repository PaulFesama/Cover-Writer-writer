# Cover Letter Writer setup

The editor is a manual, client-side writing tool. Letter text, names, job details,
and personal contact information stay in tab memory. There is no AI generation,
document upload, autosave, or document data in analytics.

## GitHub Pages

1. Push the repository to GitHub and choose **Settings → Pages → Build and
   deployment → GitHub Actions**.
2. Add the following repository Actions secrets:
   - `VITE_SUPABASE_URL`: HTTPS URL for the Supabase project.
   - `VITE_SUPABASE_ANON_KEY`: Supabase anon / publishable key.
   - Optional `VITE_GOOGLE_ADS_CLIENT_ID` and `VITE_GOOGLE_ADS_SLOT_ID`: publisher and responsive banner IDs.
3. Never put a Supabase service-role key in GitHub Actions or any `VITE_*` setting.
   Browser build values are public by design; table access is protected by RLS.
4. Push to `main` or run **Deploy to GitHub Pages** manually from Actions.
5. Use the hash route `/#/admin`; the deploy workflow builds relative assets and
   sends the root `dist/` folder to Pages. The first Pages deployment may need
   the repository's Pages source set to GitHub Actions.

The workflow deploys the static app, not your Supabase schema. Run the SQL setup
in the Supabase SQL Editor before using connected features. If you already ran an
older version, run the updated root `supabase_setup.sql` again to add the vacancy
location field; the script preserves existing vacancy rows.

## Supabase and admin

1. Create a Supabase project, then run the repository-root `supabase_setup.sql`
   in its SQL Editor. After app updates that change the schema, rerun the updated
   script; it adds the optional vacancy location column without deleting rows.
2. In Supabase Authentication, create an administrator email/password account.
3. Set trusted `app_metadata.role` to `admin` with the commented SQL at the end
   of the setup script. Use the Auth user's UUID. Do not use editable
   `user_metadata`. Sign out and back in to refresh the token.
4. Add the same project URL and anon/publishable key as Replit Secrets if using
   the Replit Preview; the GitHub Actions secrets only configure Pages builds.
   For Preview ads, add `VITE_GOOGLE_ADS_CLIENT_ID` and
   `VITE_GOOGLE_ADS_SLOT_ID` there as well.
5. Open `/admin` in Preview or `/#/admin` on Pages. Admin sessions stay in RAM
   and will require sign-in again after a reload.

The script creates `app_settings`, `pro_keys`, `vacancies`, and `usage_logs`;
it does not drop or overwrite the earlier `analytics_events`, `active_sessions`,
`pro_licenses`, or `job_listings` tables. Existing rows in those older tables
are left untouched.

## Plans and WhatsApp

The administrator can create one-month keys (30 days, K15) and three-month keys
(90 days, K21 total), set the WhatsApp number, manage vacancies, extend or revoke
keys, and reset a device binding. A new key is bound to the first browser that
activates it. WhatsApp uses an international phone number without spaces, `+`,
or punctuation.

## Free drafting, PDF downloads, and device ID

Drafting, editing, and starting new letters are unlimited for Free users. Free
users may export three final PDFs in a rolling seven-day window. With Supabase
connected, `reserve_download` enforces this per device atomically so concurrent
tabs cannot exceed the limit. The local fallback stores only recent download
timestamps in `localStorage`; it is used when Supabase is not configured or the
counter is unreachable. Pro exports are unlimited. Pro keys are checked at
startup and while the tab stays open; expired keys are cleared from the local Pro
session and return to Free.

Because free use does not require sign-in, the site creates a random first-party
UUID in `localStorage` to keep server-side download counts and device binding
consistent. It is not a browser hardware fingerprint and does not collect
hardware attributes. Clearing browser storage, switching browsers, or private
browsing can create a new ID; the local fallback and client-provided device ID
cannot prevent deliberate quota bypass.
An administrator can reset the Pro key binding after a phone change.

Free preview text cannot be selected or copied through the page UI. This is a
casual-copy deterrent only: screenshots, browser inspection, and copies from an
already downloaded PDF cannot be technically prevented in a client-side app.

The old request for “40% Free / 60% Pro API bandwidth” is not a feature in this
manual editor: there is no letter-generation API or request queue, so no
generation traffic can be prioritized. Neither draft text nor PDF contents are
sent to Supabase.

## Vacancies and analytics

Free users receive all public vacancies and at most four Pro-only title teasers;
the database function does not return hidden company, location, description, or
due-date values. Pro users receive full active listings. Public listings and
unlocked Pro listings display location when one is provided. Applying with a
vacancy updates the in-memory letter only. Analytics contains event category, a
random device UUID, and optional vacancy ID—not a letter or any written text.

Active counts use a 90-second heartbeat window and unique device IDs; daily
active users use UTC midnight. Page views show today, rolling seven-day, and
all-time counts. Analytics rows are retained for these totals and are not pruned.
This is approximate, not a billing or fraud prevention measure. Public Supabase
RPCs do not implement per-IP abuse controls.

## Privacy and PDF limits

The only browser-persisted writer state is a random device UUID, a Pro
activation key, and up to three recent Free download timestamps. Supabase
separately stores the administrator-entered Pro customer name with the license
and anonymous usage event categories. No letter fields or sender-field edits
are persisted. A refreshed tab starts with a clean letter.

The document preview and vector PDF use Helvetica with an Arial/sans-serif
browser fallback. Helvetica is one of jsPDF's built-in fonts, so export does not
download or require external font files.

AdSense IDs are optional. Free users see a consent card; the asynchronous ad
script loads only after they choose “Show ad” and only inside an opaque-origin,
sandboxed iframe. Pro users never mount the ad component. The iframe cannot
access the writer DOM or browser storage. Review Google's consent/AdSense
requirements and use a certified consent tool where applicable; a simple opt-in
is not a replacement for a required CMP.

The administrator-entered Pro customer name is stored with its Pro key so the
app can show the license profile and prefill the sender field in RAM. It is
separate from the sender name typed into the letter. The sender address field is
also RAM-only and is included in the preview and PDF.

## Commands

- Replit Preview: run the managed `artifacts/cover-letter-writer: web` workflow.
- Static GitHub Pages build: `pnpm --filter @workspace/cover-letter-writer run build:pages`
- TypeScript check: `pnpm --filter @workspace/cover-letter-writer run typecheck`
