# Cover Letter Writer

The writer runs without a backend. Document data never leaves the browser and is
never saved. Supabase enables only vacancies, Pro licensing, anonymous counters,
and the protected admin dashboard.

## Connect Supabase

1. Create a Supabase project you control.
2. Run `public/supabase-setup.sql` once in a fresh project's SQL Editor. The script
   is transactional; do not rerun it over an already initialized schema.
3. Add these Replit Secrets:
   - `VITE_SUPABASE_URL`: HTTPS Supabase project URL.
   - `VITE_SUPABASE_ANON_KEY`: anon / publishable key. **Never a service-role key.**
   - `VITE_GOOGLE_ADS_CLIENT_ID`: optional `ca-pub-…` publisher ID.
   - `VITE_GOOGLE_ADS_SLOT_ID`: optional numeric slot ID.
4. Restart the web workflow after changing values; Vite embeds `VITE_*` values at
   build time. Publish again after changing production values.
5. Create an email/password user in Supabase Authentication. Assign its trusted
   `app_metadata.role` to `admin` with the commented SQL at the end of the setup
   file. Sign out and back in to refresh its claims.
6. Open `/admin`. Supabase RLS, not merely the route, enforces admin privileges.
   Admin auth sessions are kept in RAM, so refresh requires signing in again.
   Disable public email signup if it is not otherwise needed.

No Replit database is used. Publishing does not apply SQL to external Supabase:
run this setup in the target Supabase project yourself.

## Exact Arial vector PDFs

The editor requests system Arial, with a sans-serif fallback. Exact embedded Arial
PDFs require licensed TrueType files that you are entitled to distribute/embed:

```
public/fonts/arial.ttf
public/fonts/arialbd.ttf
public/fonts/ariali.ttf
public/fonts/arialbi.ttf
```

No proprietary fonts are bundled without a license. Without these files, the
download flow explicitly asks permission to use Helvetica rather than silently
claiming the PDF uses Arial. Body/header are 11 CSS px = 8.25 pt; subject is 14
CSS px = 10.5 pt. jsPDF is loaded only when downloading. All PDF text is vector,
with bold, italic, underline, bullets, alignment, and multi-page wrapping.

## Privacy boundaries

- React state and editor DOM are the only document storage.
- No document autosave, cookies, sessionStorage, database writes, or AI requests.
- Only a random validated Pro verification token is kept in localStorage.
- The device fingerprint is a SHA-256 hash of that random browser token. It does
  not collect hardware attributes or claim to identify a physical device.
- Clearing site storage, switching browsers, or private browsing creates a new
  identity and requires an administrator to reset the license binding.
- This is browser-bound activation, not tamper-proof hardware DRM. A user who
  deliberately copies the bearer token can copy their browser identity.
- Letter text is never passed into analytics. Events have only an enum and
  optional vacancy UUID. Presence uses a fresh random RAM-only UUID per tab.
- Like all network services, Supabase and its infrastructure can process network
  metadata such as IP addresses independently of these application tables.
- No service worker, client document cache, or document URL parameters are used.
- Browsers/OS clipboard, extensions, screenshots, print spoolers, PDF downloads,
  and keyboard input services are outside the app's storage boundary.

## Ads

Ads are opt-in for Free users and only load after license verification resolves.
No Google script is ever loaded into the editor page. The ad code runs inside an
opaque-origin sandboxed iframe with only `allow-scripts`, never
`allow-same-origin`, and receives only the public publisher and slot IDs. It
cannot access letter DOM or parent storage. Pro activation unmounts the entire
iframe, disposing its scripts.

The strict sandbox can cause AdSense not to fill. Never weaken it to make ads
work: use a separately hosted, cross-origin ad page if AdSense requires more
capabilities. Real ad delivery depends on publisher approval, consent/compliance
requirements, browser restrictions, and AdSense support for the integration.
The opt-in prompt is not a substitute for a Google-certified CMP where required.
Do not put real personal data into advertising configuration or admin notes.

## Operations and limitations

- `/` is the writer; `/admin` is lazy-loaded. Vite's SPA fallback supports direct
  route navigation. The artifact's managed build/serve workflow provides routing.
- No fake vacancies, licenses, counters, or demo admin bypass are shipped.
- Active-user counts use 30-second heartbeats and a 90-second activity window;
  admin counters refresh every 30 seconds. Today means UTC.
- RLS masks Pro vacancy details at the RPC/database boundary, not CSS alone.
- Activation uses `SELECT … FOR UPDATE` to avoid two devices claiming one key.
- Anonymous analytics are aggregate estimates, not fraud-proof billing counters.
  Add Supabase Edge/API abuse controls and rate limiting before high-volume
  public exposure. SQL RPCs alone cannot provide strong per-IP rate limits.
- Admin lists show the most recent 500 records to bound memory use.
- Before a public launch, configure provider retention, backups, abuse protection,
  AdSense consent requirements, and validate the SQL in your actual project.

## Commands

Use the managed `artifacts/cover-letter-writer: web` workflow to run the app.
Run `pnpm --filter @workspace/cover-letter-writer run typecheck` for static checks.
The production build is managed with the artifact-provided `PORT` and `BASE_PATH`.
