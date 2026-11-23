import { useEffect, useState } from 'react';
import { Briefcase, ExternalLink, Lock, Mail, RefreshCw, Wand2, WifiOff } from 'lucide-react';
import { Modal } from './Modal';
import { configured, listJobs, recordEvent, type Job } from '@/lib/backend';

function safeHttps(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}
function safeEmail(e: string | null): string | null {
  return e && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(e) ? e : null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  pro: boolean;
  onApply: (job: Job) => void;
  onUnlock: () => void;
}

export function JobsDrawer({ open, onClose, pro, onApply, onUnlock }: Props) {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [applied, setApplied] = useState<string | null>(null);

  async function load() {
    if (!configured) return;
    setLoading(true);
    setError(false);
    try {
      setJobs(await listJobs());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) { setApplied(null); void load(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pro]);

  function track(id: string) { recordEvent('job_click', id).catch(() => undefined); }

  return (
    <Modal open={open} onClose={onClose} variant="drawer" title="Current vacancies" description="Tap Auto-Fill to address your letter. Your text stays on this device.">
      {!configured ? (
        <div className="empty" data-testid="status-jobs-disconnected">
          <div className="ring"><WifiOff size={22} /></div>
          <h3>Vacancies are offline</h3>
          The listings service is not connected yet. You can keep writing; everything else works without it.
        </div>
      ) : loading && !jobs ? (
        [0, 1, 2].map((i) => (
          <div className="card" key={i}>
            <div className="skel" style={{ height: 16, width: '60%' }} />
            <div className="skel" style={{ height: 12, width: '40%', marginTop: 10 }} />
            <div className="skel" style={{ height: 40, marginTop: 14 }} />
          </div>
        ))
      ) : error ? (
        <div className="empty">
          <div className="ring"><WifiOff size={22} /></div>
          <h3>Could not load vacancies</h3>
          <p style={{ marginBottom: 14 }}>Check your connection and try again.</p>
          <button className="btn" onClick={load} data-testid="button-jobs-retry"><RefreshCw size={16} />Retry</button>
        </div>
      ) : !jobs || jobs.length === 0 ? (
        <div className="empty" data-testid="status-jobs-empty">
          <div className="ring"><Briefcase size={22} /></div>
          <h3>No open vacancies right now</h3>
          New roles are posted from time to time. Your letter works with any application in the meantime.
        </div>
      ) : (
        jobs.map((job) => {
          const locked = job.locked || (job.tier === 'pro' && !pro);
          if (locked) {
            return (
              <div className="card locked-card" key={job.id} data-testid={`card-job-locked-${job.id}`}>
                <div className="ghost" aria-hidden="true">
                  <div className="ghost-line" style={{ width: '70%', height: 14 }} />
                  <div className="ghost-line" style={{ width: '45%' }} />
                  <div className="ghost-line" style={{ width: '92%', marginTop: 14 }} />
                  <div className="ghost-line" style={{ width: '80%' }} />
                </div>
                <div className="veil">
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Lock size={16} />Pro vacancy</span>
                  <button className="btn btn-sm btn-primary" onClick={onUnlock} data-testid={`button-unlock-job-${job.id}`}>Enter Pro key</button>
                </div>
              </div>
            );
          }
          const url = safeHttps(job.apply_url);
          const mail = safeEmail(job.contact_email);
          return (
            <article className="card job" key={job.id} data-testid={`card-job-${job.id}`}>
              <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                <h3>{job.job_title}</h3>
                {job.tier === 'pro' && <span className="pro-pill">Pro</span>}
              </div>
              <div className="meta">{[job.company_name, job.location].filter(Boolean).join(' · ')}</div>
              {job.summary && <p>{job.summary}</p>}
              <div className="acts">
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => { onApply(job); setApplied(job.id); track(job.id); }}
                  data-testid={`button-autofill-${job.id}`}
                >
                  <Wand2 size={16} />{applied === job.id ? 'Applied to letter' : 'Auto-Fill letter'}
                </button>
                {url && (
                  <a className="btn btn-sm" href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" onClick={() => track(job.id)} data-testid={`link-apply-${job.id}`}>
                    <ExternalLink size={16} />Apply
                  </a>
                )}
                {mail && (
                  <a className="btn btn-sm" href={`mailto:${mail}?subject=${encodeURIComponent(`Application for ${job.job_title}`)}`} rel="noopener noreferrer" referrerPolicy="no-referrer" onClick={() => track(job.id)} data-testid={`link-email-${job.id}`}>
                    <Mail size={16} />Email
                  </a>
                )}
              </div>
            </article>
          );
        })
      )}
    </Modal>
  );
}
