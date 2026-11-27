import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Copy, LogOut, Pencil, Plus, RefreshCw, Trash2, WifiOff } from 'lucide-react';
import { Modal, Confirm } from '@/components/Modal';
import {
  configured, createProKey, deleteVacancy, getProKeys, getStats, getWhatsAppNumber, isAdmin,
  listAdminVacancies, saveVacancy, signInAdmin, signOutAdmin, updateProKey, updateWhatsAppNumber,
  type ProKey, type Vacancy,
} from '@/lib/backend';

type Stats = { active_free: number; active_pro: number; daily_active: number; views_today: number; views_7_days: number; views_all_time: number; drafts_today: number; pdf_exports: number; job_clicks: number };
type Flash = { kind: 'ok' | 'err'; text: string } | null;
const errText = (e: unknown, fallback: string) => e instanceof Error && e.message ? e.message : fallback;
const extendedExpiry = (expiresAt: string, days: number) => new Date(Math.max(Date.now(), new Date(expiresAt).getTime()) + days * 86400000).toISOString();

function Shell({ children, onSignOut }: { children: ReactNode; onSignOut?: () => void }) {
  return <div className="app"><header className="topbar"><div className="topbar-in">
    <div className="brand"><span className="brand-mark" aria-hidden="true">CL</span><span>Admin<small>Private control room</small></span></div>
    <Link to="/" className="btn btn-ghost btn-icon" aria-label="Back to writer"><ArrowLeft size={20} /></Link>
    {onSignOut && <button className="btn btn-sm" onClick={onSignOut}><LogOut size={15} />Sign out</button>}
  </div></header><main className="desk" style={{ paddingBottom: 48 }}>{children}</main></div>;
}

export default function Admin() {
  const [phase, setPhase] = useState<'signin' | 'checking' | 'in'>('checking');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'overview' | 'keys' | 'vacancies' | 'settings'>('overview');

  useEffect(() => {
    let active = true;
    if (!configured) { setPhase('signin'); return () => { active = false; }; }
    isAdmin().then((ok) => { if (active) setPhase(ok ? 'in' : 'signin'); })
      .catch(() => { if (active) setPhase('signin'); });
    return () => { active = false; };
  }, []);

  async function signIn(e: FormEvent) {
    e.preventDefault(); setPhase('checking'); setError(null);
    try {
      await signInAdmin(email.trim(), password);
      if (!(await isAdmin())) { await signOutAdmin().catch(() => undefined); throw new Error('This account does not have admin access.'); }
      setPassword(''); setPhase('in');
    } catch (e) { setPassword(''); setError(errText(e, 'Sign-in failed. Check your credentials.')); setPhase('signin'); }
  }
  async function signOut() {
    await signOutAdmin().catch(() => undefined);
    setEmail(''); setPassword(''); setPhase('signin'); setTab('overview');
  }

  if (!configured) return <Shell><div className="card empty"><div className="ring"><WifiOff size={22} /></div><h3>Backend not connected</h3>Admin access requires a configured Supabase service. No admin actions are available offline.</div></Shell>;
  if (phase !== 'in') return <Shell>
    {phase === 'checking' ? <div className="card" style={{ maxWidth: 440, margin: '24px auto' }}><div className="skel" style={{ height: 24, width: '60%' }} /><div className="skel" style={{ height: 48, marginTop: 18 }} /></div> :
      <form className="card" style={{ maxWidth: 440, margin: '24px auto' }} onSubmit={signIn} autoComplete="off">
        <h1 style={{ fontSize: 22, fontWeight: 700 }}>Admin sign-in</h1><p className="small" style={{ margin: '6px 0 18px' }}>Restricted to approved administrator accounts. Session is not persisted in this app.</p>
        <div className="field"><label htmlFor="admin-email">Email</label><input id="admin-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></div>
        <div className="field"><label htmlFor="admin-password">Password</label><input id="admin-password" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></div>
        {error && <div className="alert err" role="alert" style={{ marginBottom: 14 }}>{error}</div>}
        <button className="btn btn-primary btn-block" disabled={!email || !password}>Sign in securely</button>
      </form>}
  </Shell>;
  return <Shell onSignOut={signOut}>
    <div className="tabs" role="tablist" aria-label="Admin sections">
      {(['overview', 'keys', 'vacancies', 'settings'] as const).map((value) => <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}
    </div>
    {tab === 'overview' && <Overview />}
    {tab === 'keys' && <Keys />}
    {tab === 'vacancies' && <Vacancies />}
    {tab === 'settings' && <Settings />}
  </Shell>;
}

function Overview() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [last, setLast] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setStats(await getStats()); setError(null); setLast(new Date().toISOString()); }
    catch (e) { setError(errText(e, 'Could not load current stats.')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); const timer = window.setInterval(load, 30000); return () => window.clearInterval(timer); }, [load]);
  const metrics: [string, keyof Stats][] = [['Active Free', 'active_free'], ['Active Pro', 'active_pro'], ['Daily active users', 'daily_active'], ['Views today', 'views_today'], ['Views · 7 days', 'views_7_days'], ['Views · all time', 'views_all_time'], ['Drafts today', 'drafts_today'], ['PDF exports', 'pdf_exports'], ['Vacancy clicks', 'job_clicks']];
  return <>
    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}><span className="small">{last ? `Updated ${new Date(last).toLocaleTimeString()}` : loading ? 'Loading live stats…' : 'Stats unavailable'}</span><button className="btn btn-sm" onClick={() => void load()}><RefreshCw size={14} />Refresh</button></div>
    {error && <div className="alert err" role="alert" style={{ marginBottom: 12 }}>{error}<button className="btn btn-sm" onClick={() => void load()}>Retry</button></div>}
    <div className="stats">{metrics.map(([label, key]) => <div className={`stat${key === 'daily_active' ? ' hero' : ''}`} key={key}><div className="k">{label}</div><div className="v">{stats ? stats[key].toLocaleString() : <span className="skel" style={{ display: 'inline-block', width: 62, height: 28 }} aria-label="Loading value" />}</div></div>)}</div>
  </>;
}

function Keys() {
  const [keys, setKeys] = useState<ProKey[] | null>(null);
  const [name, setName] = useState('');
  const [plan, setPlan] = useState<'1_month' | '3_months'>('1_month');
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<Flash>(null);
  const [confirm, setConfirm] = useState<ProKey | null>(null);
  const [resetConfirm, setResetConfirm] = useState<ProKey | null>(null);
  const load = useCallback(async () => { try { setKeys(await getProKeys()); } catch (e) { setFlash({ kind: 'err', text: errText(e, 'Could not load Pro keys.') }); } }, []);
  useEffect(() => { void load(); }, [load]);
  async function act(run: () => Promise<void>, success: string) {
    setBusy(true);
    try { await run(); setFlash({ kind: 'ok', text: success }); await load(); }
    catch (e) { setFlash({ kind: 'err', text: errText(e, 'Action failed.') }); }
    finally { setBusy(false); }
  }
  async function create(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await act(async () => { await createProKey({ user_name: name.trim(), plan_type: plan }); }, 'Pro key generated.');
    setName('');
  }
  return <>
    <form className="card" onSubmit={create} autoComplete="off">
      <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>Issue a customer key</h2>
      <div className="admin-form-grid">
        <div className="field"><label htmlFor="key-customer">Customer name</label><input id="key-customer" className="input" value={name} onChange={(e) => setName(e.target.value)} required /></div>
        <div className="field"><label htmlFor="key-plan">Duration</label><select id="key-plan" className="select" value={plan} onChange={(e) => setPlan(e.target.value as typeof plan)}><option value="1_month">1 month · K15</option><option value="3_months">3 months · K21</option></select></div>
      </div>
      <button className="btn btn-primary" disabled={busy || !name.trim()}><Plus size={16} />Generate key</button>
    </form>
    {flash && <div className={`alert ${flash.kind}`} role={flash.kind === 'err' ? 'alert' : 'status'} style={{ margin: '12px 0' }}>{flash.text}</div>}
    <div className="row" style={{ justifyContent: 'space-between', margin: '14px 0 10px' }}><h2 style={{ fontSize: 17, fontWeight: 700 }}>Issued keys</h2><button className="btn btn-sm" onClick={() => void load()}><RefreshCw size={14} />Refresh</button></div>
    <div className="list">
      {!keys ? [0, 1].map((i) => <div className="card" key={i}><div className="skel" style={{ height: 18, width: '55%' }} /><div className="skel" style={{ height: 12, width: '35%', marginTop: 10 }} /></div>)
        : keys.length === 0 ? <div className="card empty">No Pro keys yet. Create the first customer key above.</div>
          : keys.map((key) => <article className="card" key={key.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}><strong>{key.user_name}</strong><span className={`badge ${!key.is_active ? 'revoked' : new Date(key.expires_at).getTime() <= Date.now() ? 'expired' : 'active'}`}>{!key.is_active ? 'revoked' : new Date(key.expires_at).getTime() <= Date.now() ? 'expired' : key.bound_device_id ? 'active' : 'unused'}</span></div>
            <div className="keytxt mono-value" style={{ marginTop: 8 }}>{key.activation_key}</div>
            <p className="small" style={{ marginTop: 8 }}>{key.plan_type === '1_month' ? '1 month' : '3 months'} · Expires {new Date(key.expires_at).toLocaleString()}<br />Device: {key.bound_device_id || 'Not bound'}<br />Created {new Date(key.created_at).toLocaleDateString()}</p>
            <div className="key-actions">
              <button className="btn btn-sm" onClick={() => navigator.clipboard?.writeText(key.activation_key).then(() => setFlash({ kind: 'ok', text: 'Key copied.' })).catch(() => setFlash({ kind: 'err', text: 'Clipboard access was denied.' }))}><Copy size={14} />Copy</button>
              <button className="btn btn-sm" disabled={busy || !key.bound_device_id} onClick={() => setResetConfirm(key)}>Reset device</button>
              <button className="btn btn-sm" disabled={busy} onClick={() => void act(() => updateProKey(key.id, { expires_at: extendedExpiry(key.expires_at, 30), is_active: true }), 'Extended by 30 days.')}>+30 days</button>
              <button className="btn btn-sm" disabled={busy} onClick={() => void act(() => updateProKey(key.id, { expires_at: extendedExpiry(key.expires_at, 90), is_active: true }), 'Extended by 90 days.')}>+90 days</button>
              <button className={`btn btn-sm ${key.is_active ? 'btn-danger' : ''}`} disabled={busy} onClick={() => key.is_active ? setConfirm(key) : void act(() => updateProKey(key.id, { is_active: true }), 'Key reactivated.')}>{key.is_active ? 'Revoke' : 'Reactivate'}</button>
            </div>
          </article>)}
    </div>
    <Confirm open={!!resetConfirm} title="Reset this device lock?" message={`${resetConfirm?.user_name ?? 'This customer'} will need to activate the key again. The current device will lose Pro access on its next check.`} confirmLabel="Reset device lock" danger busy={busy} onCancel={() => setResetConfirm(null)} onConfirm={() => { const item = resetConfirm; setResetConfirm(null); if (item) void act(() => updateProKey(item.id, { bound_device_id: null }), 'Device binding reset.'); }} />
    <Confirm open={!!confirm} title="Revoke this Pro key?" message={`${confirm?.user_name ?? 'This customer'} will lose Pro access on their next verification.`} confirmLabel="Revoke key" danger busy={busy} onCancel={() => setConfirm(null)} onConfirm={() => { const item = confirm; setConfirm(null); if (item) void act(() => updateProKey(item.id, { is_active: false }), 'Key revoked.'); }} />
  </>;
}

type VacancyInput = { title: string; description: string; due_date: string; company: string; location: string; show_on_free: boolean; is_active: boolean };
const blankVacancy: VacancyInput = { title: '', description: '', due_date: '', company: '', location: '', show_on_free: true, is_active: true };
const editVacancy = (item: Vacancy): VacancyInput => ({ title: item.title, description: item.description ?? '', due_date: item.due_date?.slice(0, 10) ?? '', company: item.company ?? '', location: item.location ?? '', show_on_free: item.show_on_free, is_active: item.is_active ?? true });

function Vacancies() {
  const [list, setList] = useState<Vacancy[] | null>(null);
  const [editing, setEditing] = useState<{ id?: string; input: VacancyInput } | null>(null);
  const [removing, setRemoving] = useState<Vacancy | null>(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<Flash>(null);
  const load = useCallback(async () => { try { setList(await listAdminVacancies()); } catch (e) { setFlash({ kind: 'err', text: errText(e, 'Could not load vacancies.') }); } }, []);
  useEffect(() => { void load(); }, [load]);
  const update = (patch: Partial<VacancyInput>) => setEditing((old) => old ? { ...old, input: { ...old.input, ...patch } } : old);
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!editing) return;
    if (!editing.input.title.trim() || !editing.input.company.trim()) { setFlash({ kind: 'err', text: 'Title and company are required.' }); return; }
    setBusy(true);
    try {
      await saveVacancy({ ...editing.input, title: editing.input.title.trim(), company: editing.input.company.trim(), location: editing.input.location.trim() || null, description: editing.input.description.trim(), due_date: editing.input.due_date || null }, editing.id);
      setEditing(null); setFlash({ kind: 'ok', text: 'Vacancy saved.' }); await load();
    } catch (e) { setFlash({ kind: 'err', text: errText(e, 'Could not save vacancy.') }); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!removing) return;
    setBusy(true);
    try { await deleteVacancy(removing.id); setFlash({ kind: 'ok', text: 'Vacancy deleted.' }); setRemoving(null); await load(); }
    catch (e) { setFlash({ kind: 'err', text: errText(e, 'Could not delete vacancy.') }); }
    finally { setBusy(false); }
  }
  return <>
    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}><button className="btn btn-primary" onClick={() => setEditing({ input: { ...blankVacancy } })}><Plus size={16} />New vacancy</button><button className="btn btn-sm" onClick={() => void load()}><RefreshCw size={14} />Refresh</button></div>
    {flash && <div className={`alert ${flash.kind}`} role={flash.kind === 'err' ? 'alert' : 'status'} style={{ marginBottom: 12 }}>{flash.text}</div>}
    <div className="list">
      {!list ? <div className="card"><div className="skel" style={{ height: 18, width: '50%' }} /></div>
        : list.length === 0 ? <div className="card empty">No vacancies yet. Create a listing for the writer.</div>
          : list.map((item) => <article className="card job" key={item.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}><h3>{item.title}</h3><span className={`badge ${item.show_on_free ? 'free' : 'pro'}`}>{item.show_on_free ? 'Public' : 'Pro teaser'}</span></div>
            <div className="meta">{item.company || 'No company'}{item.location && <> · {item.location}</>} · {item.due_date ? `Due ${item.due_date}` : 'No closing date'} · {item.is_active === false ? 'Inactive' : 'Active'} · {item.show_on_free ? 'Public' : 'Pro title teaser'}</div>
            {item.description && <p className="description">{item.description}</p>}
            <div className="row" style={{ marginTop: 12 }}><button className="btn btn-sm" onClick={() => setEditing({ id: item.id, input: editVacancy(item) })}><Pencil size={14} />Edit</button><button className="btn btn-sm btn-ghost" onClick={() => setRemoving(item)} aria-label={`Delete ${item.title}`}><Trash2 size={16} />Delete</button></div>
          </article>)}
    </div>
    <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit vacancy' : 'New vacancy'} wide>
      {editing && <form onSubmit={submit} autoComplete="off">
        <div className="admin-form-grid">
          <div className="field"><label htmlFor="vac-title">Title</label><input id="vac-title" className="input" value={editing.input.title} onChange={(e) => update({ title: e.target.value })} required /></div>
          <div className="field"><label htmlFor="vac-company">Company</label><input id="vac-company" className="input" value={editing.input.company} onChange={(e) => update({ company: e.target.value })} required /></div>
          <div className="field"><label htmlFor="vac-location">Location <span className="small">(optional)</span></label><input id="vac-location" className="input" value={editing.input.location} onChange={(e) => update({ location: e.target.value })} placeholder="City, region, or remote" /></div>
          <div className="field"><label htmlFor="vac-due">Closing date</label><input id="vac-due" className="input" type="date" value={editing.input.due_date} onChange={(e) => update({ due_date: e.target.value })} /></div>
          <div className="field"><label htmlFor="vac-audience">Visibility</label><select id="vac-audience" className="select" value={editing.input.show_on_free ? 'free' : 'pro'} onChange={(e) => update({ show_on_free: e.target.value === 'free' })}><option value="free">Public to Free</option><option value="pro">Pro teaser (title only)</option></select></div>
          <div className="field span-two"><label htmlFor="vac-description">Description</label><textarea id="vac-description" className="textarea" value={editing.input.description} onChange={(e) => update({ description: e.target.value })} /></div>
        </div>
        <label className="switch"><input type="checkbox" checked={editing.input.is_active} onChange={(e) => update({ is_active: e.target.checked })} />Active and visible</label>
        <div className="dialog-actions"><button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy && <span className="spin" />}Save vacancy</button></div>
      </form>}
    </Modal>
    <Confirm open={!!removing} title="Delete vacancy?" message={`“${removing?.title ?? ''}” will be permanently removed.`} confirmLabel="Delete vacancy" danger busy={busy} onCancel={() => setRemoving(null)} onConfirm={() => void remove()} />
  </>;
}

function Settings() {
  const [number, setNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try { setNumber(await getWhatsAppNumber() ?? ''); setError(null); }
    catch (e) { setError(errText(e, 'Could not load WhatsApp setting.')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setFlash(null);
    try { await updateWhatsAppNumber(number.trim()); setFlash({ kind: 'ok', text: 'WhatsApp number saved. Pricing requests now use this number.' }); }
    catch (e) { setFlash({ kind: 'err', text: errText(e, 'Could not save WhatsApp number.') }); }
    finally { setBusy(false); }
  }
  return <section className="card" style={{ maxWidth: 640 }}>
    <h2 style={{ fontSize: 18, fontWeight: 700 }}>Pricing contact</h2>
    <p className="small" style={{ margin: '6px 0 18px' }}>Set the WhatsApp destination used by the public Get Pro Key link. Use country code and digits; no plus sign required.</p>
    {loading ? <div className="skel" style={{ height: 52 }} aria-label="Loading settings" /> : error ? <div className="alert err" role="alert">{error}<button className="btn btn-sm" onClick={() => void load()}>Retry</button></div> : <form onSubmit={save}>
      <div className="field"><label htmlFor="whatsapp-number">WhatsApp number</label><input id="whatsapp-number" className="input" type="tel" inputMode="tel" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="260…" /></div>
      {flash && <div className={`alert ${flash.kind}`} role={flash.kind === 'err' ? 'alert' : 'status'} style={{ marginBottom: 12 }}>{flash.text}</div>}
      <div className="row"><button className="btn btn-primary" disabled={busy}>{busy && <span className="spin" />}Save number</button></div>
    </form>}
  </section>;
}
