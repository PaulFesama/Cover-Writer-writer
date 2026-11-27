import type { SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const configured = Boolean(url && /^https:\/\//.test(url) && anonKey);
let supabasePromise: Promise<SupabaseClient> | null = null;

const clientId = import.meta.env.VITE_GOOGLE_ADS_CLIENT_ID as string | undefined;
const slotId = import.meta.env.VITE_GOOGLE_ADS_SLOT_ID as string | undefined;
export const adConfig = clientId && /^ca-pub-\d+$/.test(clientId) && slotId && /^\d+$/.test(slotId)
  ? { client: clientId, slot: slotId } : null;

export type Tier = 'free' | 'pro';
export type LicenseStatus = {
  tier: 'free' | 'pro' | 'expired' | 'locked';
  userName: string | null;
  expiresAt: string | null;
};
export type Vacancy = {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  company: string | null;
  location: string | null;
  show_on_free: boolean;
  created_at: string;
  locked: boolean;
  is_active?: boolean;
};
export type VacancyInput = {
  title: string;
  description: string;
  due_date: string | null;
  company: string;
  location: string | null;
  show_on_free: boolean;
  is_active: boolean;
};
export type ProKey = {
  id: string;
  activation_key: string;
  user_name: string;
  plan_type: '1_month' | '3_months';
  expires_at: string;
  bound_device_id: string | null;
  is_active: boolean;
  created_at: string;
};
export type Stats = {
  active_free: number;
  active_pro: number;
  daily_active: number;
  views_today: number;
  views_7_days: number;
  views_all_time: number;
  drafts_today: number;
  pdf_exports: number;
  job_clicks: number;
};
export type UsageStatus = {
  tier: Tier;
  downloadsUsed: number;
  downloadsRemaining: number | null;
  resetAt: string | null;
  allowed: boolean;
  fallback?: boolean;
};

const DEVICE_KEY = 'clw.device.id';
const LICENSE_KEY = 'clw.pro.key';
const LOCAL_DOWNLOADS_KEY = 'clw.local.downloads';
const DOWNLOAD_LIMIT = 3;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function safeGet(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeSet(key: string, value: string): void {
  try { localStorage.setItem(key, value); }
  catch { throw new Error('Browser storage is unavailable. Allow site storage to track Free downloads and device-locked Pro keys.'); }
}
function safeRemove(key: string): void {
  try { localStorage.removeItem(key); } catch { /* storage may be disabled */ }
}
export function getDeviceId(): string {
  let id = safeGet(DEVICE_KEY);
  if (id && /^[0-9a-f-]{36}$/i.test(id)) return id;
  id = crypto.randomUUID();
  safeSet(DEVICE_KEY, id);
  return id;
}
function savedKey(): string | null {
  const key = safeGet(LICENSE_KEY);
  return key && /^PRO-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key)
    ? key : null;
}
async function getClient(): Promise<SupabaseClient> {
  if (!configured) throw new Error('Supabase is not connected yet. Local editing and PDF export are still available.');
  supabasePromise ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(url!, anonKey!, {
    auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: true },
    global: { headers: { 'X-Client-Info': 'cover-letter-writer' } },
  }));
  return supabasePromise;
}
async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const client = await getClient();
  const { data, error } = await client.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
type RawLicense = {
  status?: string; revoked?: boolean; user_name?: string | null; expires_at?: string | null;
};
function normalizeLicense(value: RawLicense | null): LicenseStatus {
  const tier = value?.status;
  return {
    tier: tier === 'pro' || tier === 'expired' || tier === 'locked' ? tier : 'free',
    userName: value?.user_name ?? null,
    expiresAt: value?.expires_at ?? null,
  };
}
export async function getLicenseStatus(): Promise<LicenseStatus> {
  const key = savedKey();
  if (!configured) {
    if (key) throw new Error('The stored Pro key cannot be verified while Supabase is disconnected.');
    return { tier: 'free', userName: null, expiresAt: null };
  }
  if (!key) return { tier: 'free', userName: null, expiresAt: null };
  const value = await rpc<RawLicense>('verify_pro_key', {
    p_key: key, p_device_id: getDeviceId(),
  });
  const result = normalizeLicense(value);
  if (result.tier === 'expired' || (value?.status === 'free' && value?.revoked)) {
    safeRemove(LICENSE_KEY);
  }
  return result;
}
export async function activatePro(key: string): Promise<{ userName: string; expiresAt: string }> {
  if (!configured) throw new Error('Supabase is not connected yet.');
  // Confirm persistence is available before binding the key on the server.
  const testKey = `${DEVICE_KEY}.check`;
  safeSet(testKey, 'ready');
  safeRemove(testKey);
  const result = await rpc<RawLicense>('activate_pro_key', {
    p_key: key.trim().toUpperCase(),
    p_device_id: getDeviceId(),
  });
  if (result.status === 'locked') {
    throw new Error('This Pro Key is already locked to another device. Contact admin on WhatsApp if you changed phones.');
  }
  if (result.status === 'expired') {
    throw new Error('Your Pro Key has expired. Renew using WhatsApp.');
  }
  if (result.status !== 'pro') throw new Error('Invalid or revoked Pro key.');
  safeSet(LICENSE_KEY, key.trim().toUpperCase());
  return { userName: result.user_name ?? '', expiresAt: result.expires_at ?? '' };
}
function localDownloadTimestamps(now = Date.now()): number[] {
  const raw = safeGet(LOCAL_DOWNLOADS_KEY);
  if (!raw) return [];
  try {
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values)) return [];
    return values
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
      .filter((value) => value > now - WEEK_MS && value <= now + 60_000)
      .sort((a, b) => a - b);
  } catch {
    return [];
  }
}
function localFallbackStatus(): UsageStatus {
  const downloads = localDownloadTimestamps();
  const now = Date.now();
  const used = downloads.length;
  const allowed = used < DOWNLOAD_LIMIT;
  return {
    // A saved key is not proof of active Pro when the network cannot verify it.
    tier: 'free',
    downloadsUsed: used,
    downloadsRemaining: Math.max(0, DOWNLOAD_LIMIT - used),
    resetAt: allowed ? null : new Date(downloads[0] + WEEK_MS).toISOString(),
    allowed,
    fallback: true,
  };
}
function normalizeUsage(raw: {
  tier?: string; downloads_used?: number; downloads_remaining?: number | null;
  reset_at?: string | null; allowed?: boolean;
}): UsageStatus {
  return {
    tier: raw.tier === 'pro' ? 'pro' : 'free',
    downloadsUsed: Number(raw.downloads_used ?? 0),
    downloadsRemaining: raw.downloads_remaining == null ? null : Number(raw.downloads_remaining),
    resetAt: raw.reset_at ?? null,
    allowed: Boolean(raw.allowed),
    fallback: false,
  };
}
export async function getUsageStatus(): Promise<UsageStatus> {
  if (!configured) return localFallbackStatus();
  try {
    const raw = await rpc<Parameters<typeof normalizeUsage>[0]>('get_usage_status', {
      p_device_id: getDeviceId(), p_key: savedKey(),
    });
    return normalizeUsage(raw);
  } catch {
    return localFallbackStatus();
  }
}
export async function createDraft(): Promise<void> {
  if (!configured) return;
  await rpc('create_draft', { p_device_id: getDeviceId(), p_key: savedKey() });
}
export async function reserveDownload(tier: Tier): Promise<UsageStatus> {
  if (configured) {
    try {
      const raw = await rpc<Parameters<typeof normalizeUsage>[0]>('reserve_download', {
        p_device_id: getDeviceId(), p_key: savedKey(),
      });
      return normalizeUsage(raw);
    } catch {
      // A verified Pro session remains unlimited if the counter service is
      // temporarily unavailable. Free users use a local, document-free ledger.
      if (tier === 'pro') {
        return { tier: 'pro', downloadsUsed: 0, downloadsRemaining: null, resetAt: null, allowed: true, fallback: true };
      }
    }
  }
  if (tier === 'pro') {
    return { tier: 'pro', downloadsUsed: 0, downloadsRemaining: null, resetAt: null, allowed: true, fallback: true };
  }
  const before = localFallbackStatus();
  if (!before.allowed) return before;
  safeSet(LOCAL_DOWNLOADS_KEY, JSON.stringify([...localDownloadTimestamps(), Date.now()]));
  return localFallbackStatus();
}
export async function listVacancies(): Promise<Vacancy[]> {
  return rpc<Vacancy[]>('list_vacancies', {
    p_key: savedKey(), p_device_id: getDeviceId(),
  });
}
export async function getWhatsAppNumber(): Promise<string | null> {
  const result = await rpc<string | null>('get_whatsapp_number');
  return result && /^[1-9]\d{6,14}$/.test(result.replace(/\D/g, ''))
    ? result.replace(/\D/g, '') : null;
}
export async function recordEvent(
  type: 'page_view' | 'job_click',
  vacancyId?: string,
): Promise<void> {
  if (!configured) return;
  await rpc('record_usage', {
    p_event_type: type, p_device_id: getDeviceId(),
    p_vacancy_id: vacancyId ?? null, p_key: savedKey(),
  });
}
export function startPresence(): () => void {
  if (!configured) return () => {};
  const id = getDeviceId();
  const beat = () => {
    if (document.visibilityState === 'visible') {
      void rpc('record_usage', {
        p_event_type: 'heartbeat', p_device_id: id, p_vacancy_id: null, p_key: savedKey(),
      }).catch(() => undefined);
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
  if (!configured) return false;
  const client = await getClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return false;
  return data.user.app_metadata?.role === 'admin';
}
export async function signInAdmin(email: string, password: string): Promise<void> {
  const client = await getClient();
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  if (!(await isAdmin())) {
    await client.auth.signOut();
    throw new Error('This account does not have administrator access.');
  }
}
export async function signOutAdmin(): Promise<void> {
  const client = await getClient();
  const { error } = await client.auth.signOut();
  if (error) throw new Error(error.message);
}
export async function getStats(): Promise<Stats> {
  return rpc<Stats>('admin_stats');
}
export async function getProKeys(): Promise<ProKey[]> {
  const client = await getClient();
  const { data, error } = await client.from('pro_keys')
    .select('id,activation_key,user_name,plan_type,expires_at,bound_device_id,is_active,created_at')
    .order('created_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return data as ProKey[];
}
export async function createProKey(input: {
  user_name: string; plan_type: '1_month' | '3_months';
}): Promise<string> {
  const userName = input.user_name.trim();
  if (!userName) throw new Error('Enter the customer’s name.');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const chars = Array.from(crypto.getRandomValues(new Uint8Array(12)),
    byte => alphabet[byte % alphabet.length]).join('');
  const activation_key = `PRO-${chars.slice(0,4)}-${chars.slice(4,8)}-${chars.slice(8)}`;
  const days = input.plan_type === '1_month' ? 30 : 90;
  const expires_at = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  const client = await getClient();
  const { error } = await client.from('pro_keys').insert({
    activation_key, user_name: userName, plan_type: input.plan_type, expires_at,
  });
  if (error) throw new Error(error.message);
  return activation_key;
}
export async function updateProKey(id: string, patch: {
  is_active?: boolean; bound_device_id?: null; expires_at?: string;
}): Promise<void> {
  const client = await getClient();
  const { error } = await client.from('pro_keys').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}
export async function extendProKey(id: string, days: 30 | 90): Promise<void> {
  const client = await getClient();
  const { data, error } = await client.from('pro_keys')
    .select('expires_at').eq('id', id).single();
  if (error) throw new Error(error.message);
  const base = Math.max(Date.now(), new Date(data.expires_at).getTime());
  await updateProKey(id, { expires_at: new Date(base + days * 86_400_000).toISOString() });
}
export async function listAdminVacancies(): Promise<Vacancy[]> {
  const client = await getClient();
  const { data, error } = await client.from('vacancies').select('*')
    .order('created_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return data as Vacancy[];
}
export async function saveVacancy(input: VacancyInput, id?: string): Promise<void> {
  if (!input.title.trim()) throw new Error('Job title is required.');
  const client = await getClient();
  const query = id
    ? client.from('vacancies').update(input).eq('id', id)
    : client.from('vacancies').insert(input);
  const { error } = await query;
  if (error) throw new Error(error.message);
}
export async function deleteVacancy(id: string): Promise<void> {
  const client = await getClient();
  const { error } = await client.from('vacancies').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
export async function updateWhatsAppNumber(number: string): Promise<void> {
  const clean = number.replace(/\D/g, '');
  if (!/^[1-9]\d{6,14}$/.test(clean)) {
    throw new Error('Enter an international phone number using digits only, without the + sign.');
  }
  const client = await getClient();
  const { error } = await client.from('app_settings').upsert({
    key: 'whatsapp_number', value: clean, updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}
