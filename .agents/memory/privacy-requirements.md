---
name: Privacy and licensing requirements
description: User-stated privacy boundaries and external setup constraints for the cover letter writer.
---

All cover letter fields and job-application text must stay in client-side RAM.
Never autosave, log, or transmit them. This also applies to analytics, error
reporting, advertising scripts, and any AI feature.

**Why:** The user explicitly requires zero document storage and no document transmission.

**How to apply:** Keep service interfaces narrowly typed; isolate advertisements
from the editor DOM. Persist only a random device UUID, a Pro activation key, and
up to three recent local PDF-export timestamps for Free-tier quota fallback. Supabase may hold the administrator-entered
Pro customer's registered name with their key, but never the letter's contents
or sender-field edits. Treat that license profile as a separate, explicit
product record.

The user requested Supabase rather than the project's built-in database and
GitHub Pages for hosting; Supabase Auth for admin access is permitted. The user
chose manual letter editing with unlimited Free drafts, not AI generation. Keep any
future generation API out unless the user explicitly changes the no-transmission
boundary.

**Why:** The specified product uses external Supabase and single-browser Pro keys.

**How to apply:** Require real configuration and SQL setup for connected features.
Explain that a random local device UUID is not hardware DRM and free quotas can be
bypassed by clearing storage. The user accepted Helvetica as the writer and PDF
font, so use jsPDF's built-in Helvetica rather than introducing external font
assets. Don't claim API priority queues when letter creation is offline/manual.
