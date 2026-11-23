---
name: Privacy and licensing requirements
description: User-stated privacy boundaries and external setup constraints for the cover letter writer.
---

All cover letter text, names, and personal details must stay in client-side RAM.
Never autosave, log, or transmit them. This also applies to analytics, error
reporting, advertising scripts, and any future AI features.

**Why:** The user explicitly requires zero document storage and no document transmission.

**How to apply:** Keep service interfaces narrowly typed; isolate advertisements
from the editor DOM. Only a random validated license verification token may be
persisted for writer-side browser recognition.

The user requested Supabase rather than the project's built-in database, and
Supabase Auth for admin access is permitted. Do not substitute a local/mock
admin system.

**Why:** The specified product uses external Supabase and single-browser Pro keys.

**How to apply:** Require real configuration and SQL setup for connected features.
Explain that browser-token binding is not hardware DRM. Exact Arial PDF embedding
needs licensed font files; never silently label Helvetica as Arial.
