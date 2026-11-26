import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Briefcase, Download, Eye, FilePlus2, Italic, KeyRound, List, Lock, PenLine, ShieldCheck, Underline,
} from 'lucide-react';
import { Modal, Confirm } from '@/components/Modal';
import { ProKeyModal } from '@/components/ProKeyModal';
import { PricingModal } from '@/components/PricingModal';
import { JobsDrawer } from '@/components/JobsDrawer';
import { AdSlot } from '@/components/AdSlot';
import { PagePreview, PAGE_DIMS } from '@/components/PagePreview';
import { configured, createDraft, getLicenseStatus, getUsageStatus, recordEvent, startPresence, type Vacancy } from '@/lib/backend';
import { createLetter, measurePages, replacePlaceholders, safeHtml, wordCount, type Letter, type PaperSize } from '@/lib/document';

const FREE_SNIPPETS = ['To Whom It May Concern,', 'Dear Hiring Manager,', 'Thank you for your time and consideration.', 'Sincerely,'];
const PRO_SNIPPETS = [
  'I am writing to express my interest in the [Job Title] position at [Company Name].',
  'In my previous role, I was responsible for [Key Responsibility], which taught me to [Skill].',
  'I would welcome the opportunity to discuss how my experience can support your team.',
  'Please find my resume attached for your review.',
  'I look forward to hearing from you.',
  'Kind regards,',
  'Respectfully,',
];

const PH = /\[[^\]\n]+\]/g;
const hasPh = (v: string) => /\[[^\]\n]+\]/.test(v);
const noAssist = { autoComplete: 'off', autoCorrect: 'off', spellCheck: false } as const;

type Status = 'checking' | 'free' | 'pro' | 'unknown';
  type UsageStatus = { tier: 'free' | 'pro'; draftsUsed: number; draftsRemaining: number | null; resetAt: string | null; allowed: boolean; fallback?: boolean };
type CmdState = { bold: boolean; italic: boolean; underline: boolean; list: boolean; align: 'left' | 'center' | 'right' };

function paintHighlights(root: HTMLElement | null) {
  const reg = (globalThis as unknown as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights;
  const HL = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  if (!reg || !HL || !root) return;
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n: Node | null;
  while ((n = walker.nextNode())) {
    const t = n.nodeValue ?? '';
    PH.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = PH.exec(t))) {
      const r = document.createRange();
      r.setStart(n, m.index);
      r.setEnd(n, m.index + m[0].length);
      ranges.push(r);
    }
  }
  reg.set('placeholder', new HL(...ranges));
}

export default function Writer() {
  const [letter, setLetter] = useState<Letter>(() => createLetter());
  const [bodyVersion, setBodyVersion] = useState(0);
  const [size, setSize] = useState<PaperSize>('a4');
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [status, setStatus] = useState<Status>('checking');
  const [licenseTier, setLicenseTier] = useState<'free' | 'pro' | 'expired' | 'locked'>('free');
  const [customerName, setCustomerName] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [usage, setUsage] = useState<UsageStatus | null>(null);
  const [usageError, setUsageError] = useState(false);
  const [usageLoading, setUsageLoading] = useState(true);
  const [proOpen, setProOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [pricingPurpose, setPricingPurpose] = useState<'purchase' | 'device-reset'>('purchase');
  const [proReason, setProReason] = useState<string | undefined>();
  const [jobsOpen, setJobsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'err' | 'ok'; text: string } | null>(null);
  const [cmd, setCmd] = useState<CmdState>({ bold: false, italic: false, underline: false, list: false, align: 'left' });

  const bodyRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLFormElement>(null);
  const savedRange = useRef<Range | null>(null);
  const draftReserved = useRef(false);
  const reservePromise = useRef<Promise<boolean> | null>(null);
  const draftAllowed = useRef(true);
  const pro = status === 'pro';

  // License + anonymous presence (no letter data involved)
  useEffect(() => {
    let alive = true;
    const verify = () => {
      getLicenseStatus()
      .then(async (license) => {
          if (!alive) return;
          setLicenseTier(license.tier);
          setCustomerName(license.userName);
          setExpiresAt(license.expiresAt);
          setStatus(license.tier === 'pro' ? 'pro' : 'free');
          if (license.tier === 'pro' && license.userName) {
            setLetter((current) => current.senderName.trim() ? current : { ...current, senderName: license.userName! });
          } else {
            const currentUsage = await getUsageStatus();
            if (alive) { setUsage(currentUsage); draftAllowed.current = currentUsage.allowed; setUsageError(false); }
          }
        })
        .catch(() => { if (alive) setStatus('unknown'); });
    };
    verify();
    const timer = window.setInterval(verify, 60000);
    window.addEventListener('focus', verify);
    getUsageStatus().then((value) => { if (alive) { setUsage(value); draftAllowed.current = value.allowed; setUsageError(false); } })
      .catch(() => { if (alive) { setUsageError(true); draftAllowed.current = true; } })
      .finally(() => { if (alive) setUsageLoading(false); });
    if (configured) recordEvent('page_view').catch(() => undefined);
    const stopPresence = configured ? startPresence() : undefined;
    return () => { alive = false; stopPresence?.(); window.clearInterval(timer); window.removeEventListener('focus', verify); };
  }, []);

  // Sync body DOM only on external changes (init, reset, auto-fill)
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.innerHTML = letter.bodyHtml;
    paintHighlights(el);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bodyVersion, mode]);

  useEffect(() => () => { (globalThis as unknown as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights?.delete('placeholder'); }, []);

  // Track selection inside body for toolbar + snippets
  useEffect(() => {
    const onSel = () => {
      const sel = document.getSelection();
      const el = bodyRef.current;
      if (!sel || !sel.rangeCount || !el) return;
      const r = sel.getRangeAt(0);
      if (!el.contains(r.commonAncestorContainer)) return;
      savedRange.current = r.cloneRange();
      try {
        const c = document.queryCommandValue('justifyCenter') === 'true' || document.queryCommandState('justifyCenter');
        const ri = document.queryCommandState('justifyRight');
        setCmd({
          bold: document.queryCommandState('bold'),
          italic: document.queryCommandState('italic'),
          underline: document.queryCommandState('underline'),
          list: document.queryCommandState('insertUnorderedList'),
          align: c ? 'center' : ri ? 'right' : 'left',
        });
      } catch { /* unsupported */ }
    };
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }, []);

  const set = <K extends keyof Letter>(k: K, v: Letter[K]) => setLetter((l) => ({ ...l, [k]: v }));

  function reserveCurrentDraft(): Promise<boolean> {
    if (pro || draftReserved.current) return Promise.resolve(true);
    if (reservePromise.current) return reservePromise.current;
    reservePromise.current = createDraft().then((result) => {
      if (!result.allowed) {
        draftAllowed.current = false;
      setUsage((old) => old ? { ...old, allowed: false, draftsRemaining: result.remaining, resetAt: result.resetAt, fallback: result.fallback } : old);
        setNotice({ kind: 'err', text: 'Your free draft limit has been reached. Try again after the reset, or activate Pro for unlimited drafts.' });
        return false;
      }
      draftReserved.current = true;
      draftAllowed.current = true;
      setUsage((old) => old ? { ...old, draftsUsed: old.draftsUsed + 1, draftsRemaining: result.remaining, resetAt: result.resetAt, allowed: true, fallback: result.fallback } : old);
      setUsageError(false);
      return true;
    }).catch(() => {
      setUsageError(true);
      setNotice({ kind: 'err', text: 'The draft limit could not be checked. Please retry before starting a new free draft.' });
      return false;
    }).finally(() => { reservePromise.current = null; });
    return reservePromise.current;
  }

  async function editDraft(action: () => void): Promise<boolean> {
    if (usageLoading && !pro) { setNotice({ kind: 'err', text: 'Checking your free draft allowance. Please wait a moment.' }); return false; }
    if (!pro && usage?.allowed === false) { draftAllowed.current = false; setNotice({ kind: 'err', text: 'Your free draft limit has been reached. Activate Pro or return after the reset.' }); setBodyVersion((v) => v + 1); return false; }
    if (!(await reserveCurrentDraft())) { setBodyVersion((v) => v + 1); return false; }
    action();
    return true;
  }

  const syncBody = useCallback(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.querySelectorAll('img, script, style, iframe, object').forEach((x) => x.remove());
    const html = el.innerHTML;
    void editDraft(() => setLetter((l) => ({ ...l, bodyHtml: html })));
    paintHighlights(el);
  }, [pro, usageLoading, usage]);

  function restoreSelection() {
    const el = bodyRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const sel = document.getSelection();
    if (!sel) return;
    let r = savedRange.current;
    if (!r || !el.contains(r.commonAncestorContainer)) {
      r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
    }
    sel.removeAllRanges();
    sel.addRange(r);
  }

  function exec(command: string) {
    restoreSelection();
    document.execCommand(command, false);
    syncBody();
  }

  function insertSnippet(text: string) {
    if (mode !== 'edit') setMode('edit');
    requestAnimationFrame(() => {
      restoreSelection();
      document.execCommand('insertText', false, text);
      syncBody();
    });
  }

  function onPaste(e: ClipboardEvent<HTMLDivElement>) {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    if (text) document.execCommand('insertText', false, text.replace(/\r\n?/g, '\n'));
  }
  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    const text = e.dataTransfer.getData('text/plain');
    if (text) { restoreSelection(); document.execCommand('insertText', false, text); }
  }

  function askPro(reason?: string) { setProReason(reason); setProOpen(true); }
  function openPricing(purpose: 'purchase' | 'device-reset' = 'purchase') {
    setPricingPurpose(purpose);
    setPricingOpen(true);
  }

  function applyJob(job: Vacancy): Promise<boolean> {
    return editDraft(() => applyJobToLetter(job));
  }

  function applyJobToLetter(job: Vacancy) {
    const company = job.company ?? '';
    setLetter((l) => {
      const next = replacePlaceholders(l, company, job.title);
      const details = job.description?.trim();
      return {
        ...next, company: company || next.company, subject: `Application for ${job.title}`,
        bodyHtml: details ? `${next.bodyHtml}<p>${safeHtml(details).replace(/\r?\n/g, '<br>')}</p>` : next.bodyHtml,
      };
    });
    setBodyVersion((v) => v + 1);
    setJobsOpen(false);
    setMode('edit');
    setNotice({ kind: 'ok', text: `“${job.title}” details added to this tab’s letter. Review and edit before downloading.` });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      paperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.getElementById('f-subject')?.focus({ preventScroll: true });
    }));
  }

  async function resetLetter() {
    draftReserved.current = false;
    if (!(await reserveCurrentDraft())) { draftReserved.current = false; setResetOpen(false); return; }
    setLetter(createLetter());
    savedRange.current = null;
    setBodyVersion((v) => v + 1);
    setResetOpen(false);
    setMode('edit');
    setNotice(null);
  }

  async function download() {
    if (downloading) return;
    setDownloading(true);
    setNotice(null);
    try {
      const { downloadPdf } = await import('@/lib/pdf');
      await downloadPdf(letter, size, pro);
      if (configured) recordEvent('pdf_export').catch(() => undefined);
    } catch {
      setNotice({ kind: 'err', text: 'The PDF could not be created. Your letter is still here, so please try again.' });
    } finally {
      setDownloading(false);
    }
  }

  const deferred = useDeferredValue(letter);
  const words = useMemo(() => wordCount(deferred), [deferred]);
  const pages = useMemo(() => { try { return measurePages(deferred, size); } catch { return 1; } }, [deferred, size]);
  const fits = pages <= 1;

  const field = (k: 'senderName' | 'phone' | 'email' | 'date' | 'hiringManager' | 'company' | 'salutation' | 'signOff', label: string, ph: string, extra?: { inputMode?: 'tel' | 'email' }) => (
    <div>
      <label className="flabel" htmlFor={`f-${k}`}>{label}</label>
      <input
        id={`f-${k}`}
        name={`cl-${k}-${bodyVersion}`}
        className={`lf${hasPh(letter[k]) ? ' has-ph' : ''}`}
        value={letter[k]}
        placeholder={ph}
        aria-label={label}
        onChange={(e) => { const value = e.target.value; void editDraft(() => set(k, value)); }}
        disabled={!pro && (usageLoading || usage?.allowed === false)}
        inputMode={extra?.inputMode}
        {...noAssist}
        autoCapitalize={extra ? 'off' : 'sentences'}
        data-testid={`input-${k}`}
      />
    </div>
  );

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-in">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">CL</span>
            <span>Cover Letter<small>Private writing space</small></span>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={() => setJobsOpen(true)} aria-label="Current vacancies" data-testid="button-open-jobs"><Briefcase size={20} /></button>
          <button className="btn btn-ghost btn-icon" onClick={() => setPrivacyOpen(true)} aria-label="Privacy information" data-testid="button-privacy"><ShieldCheck size={20} /></button>
          <button className="btn btn-ghost btn-icon" onClick={() => setResetOpen(true)} aria-label="Start a new letter" data-testid="button-new-letter"><FilePlus2 size={20} /></button>
          {status === 'checking' ? (
            <span className="skel" style={{ width: 64, height: 28, borderRadius: 999 }} aria-label="Checking license" />
          ) : status === 'unknown' ? (
              <button className="btn btn-sm" onClick={() => askPro()} title="License could not be verified" data-testid="button-enter-pro">Offline</button>
          ) : pro ? (
            <span className="pro-pill" data-testid="status-pro">Pro</span>
          ) : (
            <button className="btn btn-sm" onClick={() => askPro()} data-testid="button-enter-pro"><KeyRound size={15} />Pro key</button>
          )}
        </div>
      </header>

      <main className="desk">
        <div className="intro">
          <h1>Write the letter, keep it yours.</h1>
          <p>Your draft stays in this tab's memory. Replace the highlighted brackets, shape the paragraphs, then download a clean PDF. No account is needed for Free access.</p>
        </div>

        {status === 'pro' && (
          <div className={`license-strip${expiresAt && new Date(expiresAt).getTime() - Date.now() < 7 * 86400000 ? ' expiring' : ''}`} data-testid="status-license">
            <p><strong>Pro active · {customerName || 'Verified customer'}</strong><br />Unlimited local drafts · expires {expiresAt ? new Date(expiresAt).toLocaleString() : 'date unavailable'}.</p>
            <button className="btn btn-sm" onClick={() => openPricing()}>Renew Pro</button>
          </div>
        )}
        {(licenseTier === 'expired' || licenseTier === 'locked') && (
          <div className="usage-banner blocked" role="status" data-testid="banner-license-expired">
            <p><strong>{licenseTier === 'expired' ? 'Your Pro Key has expired — Renew via WhatsApp.' : 'This Pro Key is already locked to another device. Contact admin on WhatsApp if you changed phones.'}</strong>{licenseTier === 'expired' && expiresAt && <> It expired on {new Date(expiresAt).toLocaleString()}.</>}</p>
            <button className="btn btn-sm btn-primary" onClick={() => openPricing(licenseTier === 'locked' ? 'device-reset' : 'purchase')}>{licenseTier === 'expired' ? 'Renew via WhatsApp' : 'Contact admin'}</button>
          </div>
        )}
        {status === 'free' && (
          <div className={`usage-banner${usage?.allowed === false ? ' blocked' : ''}`} role={usage?.allowed === false ? 'alert' : 'status'} data-testid="status-free-usage">
            <p>{usageLoading ? 'Checking your Free draft allowance…' : usageError || usage?.fallback ? <>Fallback limit · <strong>1 new local draft per 24 hours</strong>. The weekly count could not be verified.</> : <>Free plan · <strong>{usage?.draftsUsed ?? 0} of 5 drafts used</strong> in the rolling 7-day period · {usage?.draftsRemaining ?? 0} remaining. PDF downloads do not count.</>}
              {usage?.resetAt && <> Resets {new Date(usage.resetAt).toLocaleString()}.</>}
              {usage?.allowed === false && <> The limit is reached; your current letter remains available.</>}
            </p>
            <button className="btn btn-sm" onClick={() => openPricing()}>See Pro plans</button>
          </div>
        )}
        {status === 'unknown' && <div className="usage-banner blocked" role="alert">License status could not be verified. Your current letter remains private; retry by refreshing or entering a key.</div>}

        {mode === 'edit' ? (
          <>
            <div className="toolbar" role="toolbar" aria-label="Formatting">
              {([
                ['bold', Bold, 'Bold', cmd.bold],
                ['italic', Italic, 'Italic', cmd.italic],
                ['underline', Underline, 'Underline', cmd.underline],
              ] as const).map(([c, Icon, label, on]) => (
                <button key={c} className="tb" aria-label={label} aria-pressed={on} onMouseDown={(e) => e.preventDefault()} onClick={() => exec(c)} data-testid={`button-format-${c}`}><Icon size={18} /></button>
              ))}
              <span className="tb-sep" />
              <button className="tb" aria-label="Bulleted list" aria-pressed={cmd.list} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertUnorderedList')} data-testid="button-format-list"><List size={18} /></button>
              <span className="tb-sep" />
              {([
                ['justifyLeft', AlignLeft, 'Align left', 'left'],
                ['justifyCenter', AlignCenter, 'Align center', 'center'],
                ['justifyRight', AlignRight, 'Align right', 'right'],
              ] as const).map(([c, Icon, label, a]) => (
                <button key={c} className="tb" aria-label={label} aria-pressed={cmd.align === a} onMouseDown={(e) => e.preventDefault()} onClick={() => exec(c)} data-testid={`button-${c}`}><Icon size={18} /></button>
              ))}
            </div>

            <div className="snippets" aria-label="Phrases to insert at the cursor">
              {FREE_SNIPPETS.map((s, i) => (
                <button key={s} className="chip" onMouseDown={(e) => e.preventDefault()} onClick={() => insertSnippet(s)} data-testid={`button-snippet-${i}`}>{s}</button>
              ))}
              {PRO_SNIPPETS.map((s, i) =>
                pro ? (
                  <button key={s} className="chip" onMouseDown={(e) => e.preventDefault()} onClick={() => insertSnippet(s)} data-testid={`button-snippet-pro-${i}`}>{s}</button>
                ) : (
                  <button key={s} className="chip locked" onMouseDown={(e) => e.preventDefault()} onClick={() => askPro('This phrase is part of Pro. Enter a key to unlock the full phrase library.')} aria-label={`Pro phrase locked: ${s}`} data-testid={`button-snippet-locked-${i}`}><Lock size={13} />{s.length > 34 ? `${s.slice(0, 32)}...` : s}</button>
                ),
              )}
            </div>

            <form ref={paperRef} className="paper" autoComplete="off" onSubmit={(e) => e.preventDefault()} aria-label="Cover letter">
              <div className="lgroup">
                {field('senderName', 'Your name', '[Your Name]')}
                <div>
                  <label className="flabel" htmlFor="f-address">Address</label>
                  <textarea
                    id="f-address"
                    name={`cl-address-${bodyVersion}`}
                    className={`multiline-field${hasPh(letter.address) ? ' has-ph' : ''}`}
                    value={letter.address}
                    placeholder="[Street Address, City, Postal Code]"
                    onChange={(e) => { const value = e.target.value; void editDraft(() => set('address', value)); }}
                    aria-label="Address"
                    autoComplete="off"
                    spellCheck={false}
                    disabled={!pro && (usageLoading || usage?.allowed === false)}
                    data-testid="input-address"
                  />
                </div>
                {field('phone', 'Phone', '[Phone Number]', { inputMode: 'tel' })}
                {field('email', 'Email', '[Email Address]', { inputMode: 'email' })}
              </div>
              <div className="lgroup">{field('date', 'Date', 'Date')}</div>
              <div className="lgroup">
                <div><label className="flabel" htmlFor="f-hiringManager">Hiring manager</label><textarea id="f-hiringManager" name={`cl-manager-${bodyVersion}`} className={`multiline-field${hasPh(letter.hiringManager) ? ' has-ph' : ''}`} value={letter.hiringManager} placeholder="[Hiring Manager Name]" onChange={(e) => { const v = e.target.value; void editDraft(() => set('hiringManager', v)); }} aria-label="Hiring manager" autoComplete="off" spellCheck={false} disabled={!pro && (usageLoading || usage?.allowed === false)} /></div>
                <div><label className="flabel" htmlFor="f-company">Company</label><textarea id="f-company" name={`cl-company-${bodyVersion}`} className={`multiline-field${hasPh(letter.company) ? ' has-ph' : ''}`} value={letter.company} placeholder="[Company Name]" onChange={(e) => { const v = e.target.value; void editDraft(() => set('company', v)); }} aria-label="Company" autoComplete="off" spellCheck={false} disabled={!pro && (usageLoading || usage?.allowed === false)} /></div>
              </div>
              <div className="lgroup">
                <label className="flabel" htmlFor="f-subject">Subject</label>
                <input id="f-subject" name={`cl-subject-${bodyVersion}`} className={`lf subject${hasPh(letter.subject) ? ' has-ph' : ''}`} value={letter.subject} placeholder="Application for [Job Title]" onChange={(e) => { const value = e.target.value; void editDraft(() => set('subject', value)); }} disabled={!pro && (usageLoading || usage?.allowed === false)} {...noAssist} data-testid="input-subject" />
              </div>
              <div className="lgroup">{field('salutation', 'Salutation', 'Dear Hiring Manager,')}</div>
              <div
                ref={bodyRef}
                className="body-ed"
                contentEditable={pro || (!usageLoading && usage?.allowed !== false)}
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label="Letter body"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="sentences"
                data-gramm="false"
                onInput={syncBody}
                onPaste={onPaste}
                onDrop={onDrop}
                data-testid="input-body"
              />
              {field('signOff', 'Sign-off', 'Sincerely,')}
              <div style={{ marginTop: 33, color: 'var(--ink-soft)', padding: '0 0 0 0' }} aria-hidden="true">{letter.senderName || '[Your Name]'}</div>
            </form>
          </>
        ) : (
          <>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <div className="seg" role="group" aria-label="Paper size">
                {(Object.keys(PAGE_DIMS) as PaperSize[]).map((s) => (
                  <button key={s} aria-pressed={size === s} onClick={() => setSize(s)} data-testid={`button-size-${s}`}>{PAGE_DIMS[s].label}</button>
                ))}
              </div>
              <span className="small">{pages > 1 ? `${pages} pages` : 'One page'}</span>
            </div>
            <PagePreview letter={letter} size={size} pro={pro} />
            <p className="small" style={{ textAlign: 'center' }} data-testid="text-font-note">Set in Helvetica for a consistent preview and PDF. Text remains vector-based in the downloaded file.</p>
          </>
        )}

        {notice && (
          <div className={`alert ${notice.kind}`} role={notice.kind === 'err' ? 'alert' : 'status'} style={{ marginTop: 14 }} data-testid="text-notice">
            <span style={{ flex: 1 }}>{notice.text}</span>
            <button className="btn btn-ghost btn-sm" onClick={() => setNotice(null)} aria-label="Dismiss message">Dismiss</button>
          </div>
        )}

        <p className="foot" data-testid="text-privacy-footer">
          <strong>Your letter lives only in this tab's memory.</strong> It is never saved, sent or stored. Reloading or closing the page discards it, so download your PDF before you leave.
        </p>
      </main>

      {status === 'free' && <AdSlot />}

      <div className="statusbar">
        <div className="statusbar-in">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginRight: 'auto' }}>
            <span className="words" data-testid="text-word-count"><b>{words}</b> words</span>
            <span className={`fit ${fits ? 'ok' : 'over'}`} data-testid="status-page-fit"><span className="dot" />{fits ? 'Fits on 1 page' : `Over 1 page · ${pages} pages`}</span>
          </div>
          <div className="seg" role="group" aria-label="View">
            <button aria-pressed={mode === 'edit'} onClick={() => setMode('edit')} aria-label="Edit" data-testid="button-mode-edit"><PenLine size={17} /></button>
            <button aria-pressed={mode === 'preview'} onClick={() => setMode('preview')} aria-label="Preview page" title="Preview page" data-testid="button-mode-preview"><Eye size={17} /></button>
          </div>
          <button className="btn btn-primary" onClick={download} disabled={downloading} data-testid="button-download">
            {downloading ? <span className="spin" /> : <Download size={18} />}{downloading ? 'Preparing' : 'Download PDF'}
          </button>
        </div>
      </div>

        <ProKeyModal
        open={proOpen}
        reason={proReason}
        onClose={() => setProOpen(false)}
                onActivated={(license) => { setLicenseTier('pro'); setStatus('pro'); setCustomerName(license.userName); setExpiresAt(license.expiresAt); if (license.userName) setLetter((current) => current.senderName.trim() ? current : { ...current, senderName: license.userName }); setProOpen(false); setNotice({ kind: 'ok', text: `Pro is active for ${license.userName}. Expires ${new Date(license.expiresAt).toLocaleString()}.` }); }}
        onPricing={() => { setProOpen(false); openPricing(); }}
      />
      <PricingModal open={pricingOpen} onClose={() => setPricingOpen(false)} purpose={pricingPurpose} />
      <JobsDrawer open={jobsOpen} onClose={() => setJobsOpen(false)} pro={pro} onApply={applyJob} onUnlock={() => { setJobsOpen(false); askPro('Pro vacancies are visible with an active Pro key.'); }} />
      <Confirm
        open={resetOpen}
        title="Start a new letter?"
        message="This clears everything you have written. Nothing is saved, so it cannot be recovered."
        confirmLabel="Clear and start over"
        danger
        onConfirm={resetLetter}
        onCancel={() => setResetOpen(false)}
      />
      <Modal open={privacyOpen} onClose={() => setPrivacyOpen(false)} title="How your letter is handled">
        <ul className="sub" style={{ display: 'flex', flexDirection: 'column', gap: 10, listStyle: 'none', padding: 0 }}>
          <li><b>Memory only.</b> Letter fields live only in this tab. Local storage holds a random device ID, the validated Pro key, and a draft-limit timestamp—never letter content.</li>
          <li><b>Never sent.</b> Letter content is not transmitted, logged, or included in error reports. The Pro customer's registered name is stored separately with the license; sender-field edits are not.</li>
          <li><b>Gone on reload.</b> Refreshing, closing, or starting a new letter discards it permanently. There is no autosave.</li>
          <li><b>Anonymous counts.</b> We count page views, new drafts, PDF downloads and vacancy taps against the random device ID, without letter text or personal contact details.</li>
          <li><b>Ads and AI.</b> Free ads load only after you choose “Show ad” and stay in a sandboxed frame. There is no AI assistance; vacancy autofill only places details into this tab's editor.</li>
        </ul>
        <div className="dialog-actions"><button className="btn btn-primary" onClick={() => setPrivacyOpen(false)} data-testid="button-privacy-close">Understood</button></div>
      </Modal>
    </div>
  );
}
