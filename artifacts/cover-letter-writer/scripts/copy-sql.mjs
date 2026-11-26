import { cp } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(packageDir, '../..');
await cp(resolve(repoRoot, 'supabase_setup.sql'), resolve(packageDir, 'public/supabase_setup.sql'));
