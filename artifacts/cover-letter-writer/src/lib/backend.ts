import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const configured = Boolean(url && /^https:\/\//.test(url) && anonKey);
export const supabase = configured ? createClient(url!, anonKey!, {
  auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: true },
  global: { headers: { 'X-Client-Info': 'cover-letter-writer' } },
}) : null;

export type Job = {
  id: string; job_title: string; company_name: string | null;
  location: string | null; summary: string | null; apply_url: string | null;
  contact_email: string | null; tier: 'free' | 'pro'; created_at: string;
  locked?: boolean; is_active?: boolean;
};
export type JobInput = {
  job_title: string; company_name: string; location: string; summary: string;
  apply_url: string | null; contact_email: string | null;
  tier: 'free' | 'pro'; is_active: boolean;
};
export type License = {
  id: string; activation_key: string; is_active: boolean;
  device_fingerprint: string | null; activated_at: string | null;
  notes: string; created_at: string;
};
export type Stats = {
  active_users: number; views_today: number; views_7_days: number;
  views_all_time: number; pdf_exports: number; job_clicks: number;
};
const clientId = import.meta.env.VITE_GOOGLE_ADS_CLIENT_ID as string | undefined;
const slotId = import.meta.env.VITE_GOOGLE_ADS_SLOT_ID as string | undefined;
export const adConfig = clientId && /^ca-pub-\d+$/.test(clientId) && slotId && /^\d+$/.test(slotId)
  ? { client: clientId, slot: slotId } : null;

// The only writer-side storage entry: a random verified license bearer token.
// No fingerprint attributes, document content, names, or contact details.
const TOKEN_KEY = 'clw.pro.verification';
function readToken(): string | null {
  try {
    const value = localStorage.getItem(TOKEN_KEY);
    return value && /^[a-f0-9]{64}$/.test(value) ? value : null;
  } catch { return null; }
}
function client() {
  if (!supabase) throw new Error('Supabase is not connected yet. The private writer and PDF export still work.');
  return supabase;
}
async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
export async function getLicenseStatus(): Promise<boolean> {
  const token = readToken();
  if (!configured || !token) return false;
  return rpc<boolean>('verify_pro', { p_token: token });
}
export async function activatePro(key: string): Promise<void> {
  client();
  const token = readToken() ?? Array.from(crypto.getRandomValues(new Uint8Array(32)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(token))), byte => byte.toString(16).padStart(2, '0')).join('');
  const valid = await rpc<boolean>('activate_pro', {
    p_key: key.trim().toUpperCase(), p_device_fingerprint: fingerprint, p_token: token,
  });
  if (!valid) throw new Error('The license could not be verified.');
  try { localStorage.setItem(TOKEN_KEY, token); }
  catch { throw new Error('Allow browser storage for the license token, then try again. No document content is stored.'); }
}
export async function listJobs(): Promise<Job[]> {
  return rpc<Job[]>('list_jobs', { p_token: readToken() });
}
export async function recordEvent(
  type: 'page_view' | 'pdf_export' | 'job_click', jobId?: string,
): Promise<void> {
  if (!configured) return;
  // Deliberately no generic "metadata" parameter: document data cannot enter here.
  await rpc('record_event', { p_event_type: type, p_job_id: jobId ?? null });
}
export function startPresence(): () => void {
  if (!configured) return () => {};
  const id = crypto.randomUUID(); // fresh RAM-only session on every load
  const beat = () => {
    if (document.visibilityState === 'visible') {
      void rpc('heartbeat', { p_session_id: id }).catch(() => {});
    }
  };
  beat();
  const timer = window.setInterval(beat, 30_000);
  document.addEventListener('visibilitychange', beat);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', beat);
  };
}
export async function isAdmin(): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return false;
  return data.user.app_metadata?.role === 'admin';
}
export async function signInAdmin(email: string, password: string): Promise<void> {
  const { error } = await client().auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  if (!(await isAdmin())) {
    await client().auth.signOut();
    throw new Error('This account does not have administrator access.');
  }
}
export async function signOutAdmin(): Promise<void> {
  const { error } = await client().auth.signOut();
  if (error) throw new Error(error.message);
}
export async function getStats(): Promise<Stats> {
  return rpc<Stats>('admin_stats');
}
export async function getLicenses(): Promise<License[]> {
  const { data, error } = await client().from('pro_licenses')
    .select('id,activation_key,is_active,device_fingerprint,activated_at,notes,created_at')
    .order('created_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return data as License[];
}
export async function createLicense(notes = ''): Promise<void> {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const characters = Array.from(bytes, byte => alphabet[byte % 32]).join('');
  const activation_key = `PRO-${characters.slice(0, 4)}-${characters.slice(4, 8)}-${characters.slice(8)}`;
  const { error } = await client().from('pro_licenses').insert({ activation_key, notes });
  if (error) throw new Error(error.message);
}
export async function updateLicense(id: string, patch: {
  is_active?: boolean; device_fingerprint?: null; activated_at?: null;
  verification_token_hash?: null; notes?: string;
}): Promise<void> {
  const { error } = await client().from('pro_licenses').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}
export async function getAdminJobs(): Promise<Job[]> {
  const { data, error } = await client().from('job_listings').select('*')
    .order('created_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return data as Job[];
}
export async function saveJob(job: JobInput, id?: string): Promise<void> {
  if (!job.job_title.trim() || !job.company_name.trim()) throw new Error('Title and company are required.');
  if (job.apply_url) {
    const parsed = new URL(job.apply_url);
    if (parsed.protocol !== 'https:') throw new Error('Application links must start with https://.');
  }
  const query = id ? client().from('job_listings').update(job).eq('id', id)
    : client().from('job_listings').insert(job);
  const { error } = await query;
  if (error) throw new Error(error.message);
}
export async function deleteJob(id: string): Promise<void> {
  const { error } = await client().from('job_listings').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
