import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Copy, LogOut, Pencil, Plus, RefreshCw, Trash2, WifiOff } from 'lucide-react';
import { Modal, Confirm } from '@/components/Modal';
import {
  configured, createLicense, deleteJob, getAdminJobs, getLicenses, getStats, isAdmin, saveJob, signInAdmin, signOutAdmin, updateLicense,
  type Job, type JobInput, type License, type Stats,
} from '@/lib/backend';

const utc = (iso: string | null) => {
  if (!iso) return 'never';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
};
const msg = (e: unknown, f: string) => (e instanceof Error && e.message ? e.message : f);
type Flash = { kind: 'ok' | 'err'; text: string } | null;

function Shell({ children, onSignOut }: { children: React.ReactNode; onSignOut?: () => void }) {
  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-in">
          <div className="brand"><span className="brand-mark" aria-hidden="true">CL</span><span>Admin<small>All times shown in UTC</small></span></div>
          <Link to="/" className="btn btn-ghost btn-icon" aria-label="Back to writer" data-testid="link-writer"><ArrowLeft size={20} /></Link>
          {onSignOut && <button className="btn btn-sm" onClick={onSignOut} data-testid="button-signout"><LogOut size={15} />Sign out</button>}
        </div>
      </header>
      <main className="desk" style={{ paddingBottom: 48 }}>{children}</main>
    </div>
  );
}

export default function Admin() {
  const [phase, setPhase] = useState<'signin' | 'checking' | 'in'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'overview' | 'licenses' | 'jobs'>('overview');

  async function signIn(e: FormEvent) {
    e.preventDefault();
    setPhase('checking');
    setError(null);
    try {
      await signInAdmin(email.trim(), password);
      if (!(await isAdmin())) {
        await signOutAdmin().catch(() => undefined);
        throw new Error('This account does not have admin access.');
      }
      setPassword('');
      setPhase('in');
    } catch (err) {
      setPassword('');
      setError(msg(err, 'Sign-in failed. Check your email and password.'));
      setPhase('signin');
    }
  }

  async function signOut() {
    await signOutAdmin().catch(() => undefined);
    setEmail('');
    setPhase('signin');
  }

  if (!configured) {
    return (
      <Shell>
        <div className="card empty" data-testid="status-admin-disconnected">
          <div className="ring"><WifiOff size={22} /></div>
          <h3>Backend not connected</h3>
          Supabase environment variables are missing, so admin tools are unavailable. Follow SETUP.md, then run the{' '}
          <a href={`${import.meta.env.BASE_URL}supabase-setup.sql`} download style={{ color: 'var(--accent)', textDecoration: 'underline' }} data-testid="link-sql">setup SQL</a>.
        </div>
      </Shell>
    );
  }

  if (phase !== 'in') {
    return (
      <Shell>
        <form className="card" style={{ maxWidth: 420, margin: '24px auto' }} onSubmit={signIn} autoComplete="off">
          <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Admin sign-in</h1>
          <p className="small" style={{ marginBottom: 18 }}>Session is kept in memory only. Closing the tab signs you out.</p>
          <div className="field"><label htmlFor="a-email">Email</label><input id="a-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" spellCheck={false} required data-testid="input-admin-email" /></div>
          <div className="field"><label htmlFor="a-pass">Password</label><input id="a-pass" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" required data-testid="input-admin-password" /></div>
          {error && <div className="alert err" role="alert" style={{ marginBottom: 14 }} data-testid="text-admin-error">{error}</div>}
          <button className="btn btn-primary btn-block" disabled={phase === 'checking' || !email || !password} data-testid="button-admin-signin">
            {phase === 'checking' && <span className="spin" />}{phase === 'checking' ? 'Verifying' : 'Sign in'}
          </button>
        </form>
      </Shell>
    );
  }

  return (
    <Shell onSignOut={signOut}>
      <div className="tabs" role="tablist">
        {(['overview', 'licenses', 'jobs'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} data-testid={`tab-${t}`}>{t[0].toUpperCase() + t.slice(1)}</button>
        ))}
      </div>
      {tab === 'overview' && <Overview />}
      {tab === 'licenses' && <Licenses />}
      {tab === 'jobs' && <Jobs />}
    </Shell>
  );
}

function Overview() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [at, setAt] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setStats(await getStats()); setErr(null); setAt(new Date().toISOString()); }
    catch (e) { setErr(msg(e, 'Could not load stats.')); }
  }, []);
  useEffect(() => { void load(); const t = window.setInterval(load, 30000); return () => window.clearInterval(t); }, [load]);
  const items: [string, keyof Stats][] = [['Views today (UTC)', 'views_today'], ['Views, last 7 days', 'views_7_days'], ['Views, all time', 'views_all_time'], ['PDF exports', 'pdf_exports'], ['Job clicks', 'job_clicks']];
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <span className="small">Refreshes every 30 seconds. Last: {at ? utc(at) : 'loading'}</span>
        <button className="btn btn-sm" onClick={load} data-testid="button-refresh-stats"><RefreshCw size={14} />Refresh</button>
      </div>
      {err && <div className="alert err" role="alert" style={{ marginBottom: 12 }}>{err}</div>}
      <div className="stats">
        <div className="stat hero"><div className="k">Active right now</div><div className="v" data-testid="text-stat-active">{stats ? stats.active_users : <span className="skel" style={{ display: 'inline-block', width: 60, height: 28 }} />}</div></div>
        {items.map(([k, key]) => (
          <div className="stat" key={key}><div className="k">{k}</div><div className="v" data-testid={`text-stat-${key}`}>{stats ? stats[key].toLocaleString() : <span className="skel" style={{ display: 'inline-block', width: 60, height: 28 }} />}</div></div>
        ))}
      </div>
    </>
  );
}

function licStatus(l: License): 'unused' | 'active' | 'revoked' {
  if (!l.is_active) return 'revoked';
  return l.device_fingerprint ? 'active' : 'unused';
}

function Licenses() {
  const [list, setList] = useState<License[] | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState('');
  const [filter, setFilter] = useState<'all' | 'unused' | 'active' | 'revoked'>('all');
  const [resetFor, setResetFor] = useState<License | null>(null);
  const [editNotes, setEditNotes] = useState<License | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const load = useCallback(async () => {
    try { setList(await getLicenses()); } catch (e) { setFlash({ kind: 'err', text: msg(e, 'Could not load licenses.') }); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true);
    try { await fn(); setFlash({ kind: 'ok', text: ok }); await load(); }
    catch (e) { setFlash({ kind: 'err', text: msg(e, 'Action failed.') }); }
    finally { setBusy(false); }
  }

  const shown = (list ?? []).filter((l) => filter === 'all' || licStatus(l) === filter);
  return (
    <>
      <form className="card" style={{ marginBottom: 14 }} onSubmit={(e) => { e.preventDefault(); void run(() => createLicense(notes.trim()), 'New key created.').then(() => setNotes('')); }} autoComplete="off">
        <div className="field" style={{ marginBottom: 10 }}><label htmlFor="l-notes">Notes for new key (optional)</label><input id="l-notes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. customer order reference" data-testid="input-license-notes" /></div>
        <button className="btn btn-primary" disabled={busy} data-testid="button-create-license"><Plus size={16} />Generate PRO key</button>
      </form>
      {flash && <div className={`alert ${flash.kind}`} role="status" style={{ marginBottom: 12 }} data-testid="text-license-flash">{flash.text}</div>}
      <div className="row" style={{ marginBottom: 12 }}>
        <div className="seg" role="group" aria-label="Filter">
          {(['all', 'unused', 'active', 'revoked'] as const).map((f) => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)} data-testid={`button-filter-${f}`}>{f[0].toUpperCase() + f.slice(1)}</button>)}
        </div>
        <button className="btn btn-sm btn-ghost" onClick={load} aria-label="Refresh licenses"><RefreshCw size={14} /></button>
      </div>
      <div className="list">
        {!list ? [0, 1].map((i) => <div key={i} className="card"><div className="skel" style={{ height: 18, width: '55%' }} /><div className="skel" style={{ height: 12, width: '35%', marginTop: 10 }} /></div>)
          : shown.length === 0 ? <div className="card empty">No licenses in this view.</div>
          : shown.map((l) => {
            const st = licStatus(l);
            return (
              <div className="card" key={l.id} data-testid={`card-license-${l.id}`}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="keytxt">{l.activation_key}</span>
                  <span className={`badge ${st}`}>{st}</span>
                </div>
                <div className="small" style={{ marginTop: 8 }}>
                  Created {utc(l.created_at)} · Activated {utc(l.activated_at)}<br />
                  Device: {l.device_fingerprint ? `${l.device_fingerprint.slice(0, 12)}...` : 'not bound'}
                  {l.notes && <><br />Notes: {l.notes}</>}
                </div>
                <div className="row" style={{ marginTop: 12 }}>
                  <button className="btn btn-sm" onClick={() => navigator.clipboard?.writeText(l.activation_key).then(() => setFlash({ kind: 'ok', text: 'Key copied.' }), () => undefined)} aria-label="Copy key" data-testid={`button-copy-${l.id}`}><Copy size={14} />Copy</button>
                  <button className="btn btn-sm" disabled={busy} onClick={() => run(() => updateLicense(l.id, { is_active: !l.is_active }), l.is_active ? 'Key revoked.' : 'Key reactivated.')} data-testid={`button-toggle-license-${l.id}`}>{l.is_active ? 'Revoke' : 'Reactivate'}</button>
                  <button className="btn btn-sm" disabled={busy || !l.device_fingerprint} onClick={() => setResetFor(l)} data-testid={`button-reset-binding-${l.id}`}>Reset device</button>
                  <button className="btn btn-sm btn-ghost" onClick={() => { setEditNotes(l); setNoteDraft(l.notes); }} aria-label="Edit notes" data-testid={`button-notes-${l.id}`}><Pencil size={14} /></button>
                </div>
              </div>
            );
          })}
      </div>
      <Confirm open={!!resetFor} title="Reset device binding?" message="The key will be unbound and can be activated on a new device. The current device loses Pro on its next check." confirmLabel="Reset binding" danger busy={busy}
        onCancel={() => setResetFor(null)}
        onConfirm={() => { const l = resetFor; setResetFor(null); if (l) void run(() => updateLicense(l.id, { device_fingerprint: null, activated_at: null, verification_token_hash: null }), 'Binding reset.'); }} />
      <Modal open={!!editNotes} onClose={() => setEditNotes(null)} title="Edit notes">
        <form onSubmit={(e) => { e.preventDefault(); const l = editNotes; setEditNotes(null); if (l) void run(() => updateLicense(l.id, { notes: noteDraft }), 'Notes saved.'); }} autoComplete="off">
          <div className="field"><label htmlFor="n-draft">Notes</label><textarea id="n-draft" className="textarea" value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} data-autofocus /></div>
          <div className="dialog-actions"><button type="button" className="btn" onClick={() => setEditNotes(null)}>Cancel</button><button className="btn btn-primary" data-testid="button-save-notes">Save</button></div>
        </form>
      </Modal>
    </>
  );
}

const emptyJob: JobInput = { job_title: '', company_name: '', location: '', summary: '', apply_url: null, contact_email: null, tier: 'free', is_active: true };
const toInput = (j: Job): JobInput => ({ job_title: j.job_title, company_name: j.company_name ?? '', location: j.location ?? '', summary: j.summary ?? '', apply_url: j.apply_url, contact_email: j.contact_email, tier: j.tier, is_active: j.is_active ?? true });

function Jobs() {
  const [list, setList] = useState<Job[] | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const [editing, setEditing] = useState<{ id?: string; data: JobInput } | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<Job | null>(null);

  const load = useCallback(async () => {
    try { setList(await getAdminJobs()); } catch (e) { setFlash({ kind: 'err', text: msg(e, 'Could not load jobs.') }); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const d = editing.data;
    const url = d.apply_url?.trim() || null;
    const mail = d.contact_email?.trim() || null;
    if (!d.job_title.trim()) return setFormErr('Job title is required.');
    if (url && !/^https:\/\/\S+$/.test(url)) return setFormErr('Apply URL must start with https://');
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return setFormErr('Contact email looks invalid.');
    setSaving(true); setFormErr(null);
    try {
      await saveJob({ ...d, job_title: d.job_title.trim(), apply_url: url, contact_email: mail }, editing.id);
      setEditing(null); setFlash({ kind: 'ok', text: editing.id ? 'Job updated.' : 'Job created.' }); await load();
    } catch (err) { setFormErr(msg(err, 'Could not save job.')); }
    finally { setSaving(false); }
  }

  async function act(fn: () => Promise<void>, ok: string) {
    try { await fn(); setFlash({ kind: 'ok', text: ok }); await load(); } catch (e) { setFlash({ kind: 'err', text: msg(e, 'Action failed.') }); }
  }

  const upd = (p: Partial<JobInput>) => setEditing((s) => (s ? { ...s, data: { ...s.data, ...p } } : s));

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <button className="btn btn-primary" onClick={() => { setFormErr(null); setEditing({ data: { ...emptyJob } }); }} data-testid="button-new-job"><Plus size={16} />New job</button>
        <button className="btn btn-sm btn-ghost" onClick={load} aria-label="Refresh jobs"><RefreshCw size={14} /></button>
      </div>
      {flash && <div className={`alert ${flash.kind}`} role="status" style={{ marginBottom: 12 }}>{flash.text}</div>}
      <div className="list">
        {!list ? <div className="card"><div className="skel" style={{ height: 18, width: '50%' }} /></div>
          : list.length === 0 ? <div className="card empty">No jobs yet. Create the first listing.</div>
          : list.map((j) => (
            <div className="card job" key={j.id} data-testid={`card-admin-job-${j.id}`}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <h3>{j.job_title}</h3>
                <div className="row"><span className={`badge ${j.tier === 'pro' ? 'unused' : 'free'}`}>{j.tier}</span>{j.is_active === false && <span className="badge revoked">hidden</span>}</div>
              </div>
              <div className="meta">{[j.company_name, j.location].filter(Boolean).join(' · ') || 'No company or location'} · {utc(j.created_at)}</div>
              <div className="row" style={{ marginTop: 12 }}>
                <label className="switch"><input type="checkbox" checked={j.is_active !== false} onChange={() => act(() => saveJob({ ...toInput(j), is_active: j.is_active === false }, j.id), 'Visibility updated.')} data-testid={`switch-job-active-${j.id}`} />Active</label>
                <button className="btn btn-sm" onClick={() => { setFormErr(null); setEditing({ id: j.id, data: toInput(j) }); }} data-testid={`button-edit-job-${j.id}`}><Pencil size={14} />Edit</button>
                <button className="btn btn-sm btn-ghost" onClick={() => setDel(j)} aria-label="Delete job" data-testid={`button-delete-job-${j.id}`}><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
      </div>
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit job' : 'New job'} wide>
        {editing && (
          <form onSubmit={submit} autoComplete="off">
            <div className="field"><label htmlFor="j-t">Job title</label><input id="j-t" className="input" value={editing.data.job_title} onChange={(e) => upd({ job_title: e.target.value })} data-autofocus data-testid="input-job-title" /></div>
            <div className="field"><label htmlFor="j-c">Company</label><input id="j-c" className="input" value={editing.data.company_name} onChange={(e) => upd({ company_name: e.target.value })} data-testid="input-job-company" /></div>
            <div className="field"><label htmlFor="j-l">Location</label><input id="j-l" className="input" value={editing.data.location} onChange={(e) => upd({ location: e.target.value })} data-testid="input-job-location" /></div>
            <div className="field"><label htmlFor="j-s">Summary</label><textarea id="j-s" className="textarea" value={editing.data.summary} onChange={(e) => upd({ summary: e.target.value })} data-testid="input-job-summary" /></div>
            <div className="field"><label htmlFor="j-u">Apply URL (https)</label><input id="j-u" className="input" type="url" inputMode="url" value={editing.data.apply_url ?? ''} onChange={(e) => upd({ apply_url: e.target.value })} placeholder="https://" data-testid="input-job-url" /></div>
            <div className="field"><label htmlFor="j-e">Contact email</label><input id="j-e" className="input" type="email" value={editing.data.contact_email ?? ''} onChange={(e) => upd({ contact_email: e.target.value })} data-testid="input-job-email" /></div>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div className="seg" role="group" aria-label="Tier">
                {(['free', 'pro'] as const).map((t) => <button type="button" key={t} aria-pressed={editing.data.tier === t} onClick={() => upd({ tier: t })} data-testid={`button-tier-${t}`}>{t === 'free' ? 'Free' : 'Pro'}</button>)}
              </div>
              <label className="switch"><input type="checkbox" checked={editing.data.is_active} onChange={(e) => upd({ is_active: e.target.checked })} />Active</label>
            </div>
            {formErr && <div className="alert err" role="alert" style={{ marginTop: 12 }}>{formErr}</div>}
            <div className="dialog-actions">
              <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving} data-testid="button-save-job">{saving && <span className="spin" />}Save job</button>
            </div>
          </form>
        )}
      </Modal>
      <Confirm open={!!del} title="Delete this job?" message={`"${del?.job_title ?? ''}" will be removed permanently.`} confirmLabel="Delete" danger
        onCancel={() => setDel(null)} onConfirm={() => { const j = del; setDel(null); if (j) void act(() => deleteJob(j.id), 'Job deleted.'); }} />
    </>
  );
}
