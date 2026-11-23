import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { Modal } from './Modal';
import { activatePro, configured } from '@/lib/backend';

export function ProKeyModal({ open, onClose, onActivated, reason }: { open: boolean; onClose: () => void; onActivated: () => void; reason?: string }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (open) { setKey(''); setError(null); setBusy(false); } }, [open]);

  const valid = /^PRO-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key.trim().toUpperCase());

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await activatePro(key.trim().toUpperCase());
      onActivated();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'That key could not be activated. Check it and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Enter Pro key" description={reason ?? 'Pro removes ads and the PDF watermark, and unlocks extra phrasing and Pro vacancies.'}>
      {!configured ? (
        <div className="alert info" data-testid="status-pro-disconnected">Activation is not available right now because the service is not connected. Your letter is unaffected.</div>
      ) : (
        <form onSubmit={submit} autoComplete="off" noValidate>
          <div className="field">
            <label htmlFor="pro-key">Activation key</label>
            <input
              id="pro-key"
              className="input mono"
              placeholder="PRO-XXXX-XXXX-XXXX"
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase())}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              inputMode="text"
              maxLength={18}
              data-autofocus
              data-testid="input-pro-key"
            />
          </div>
          {error && <div className="alert err" role="alert" data-testid="text-pro-error">{error}</div>}
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={onClose} data-testid="button-pro-cancel">Not now</button>
            <button type="submit" className="btn btn-primary" disabled={!valid || busy} data-testid="button-pro-activate">
              {busy ? <span className="spin" /> : <KeyRound size={18} />}{busy ? 'Checking' : 'Activate'}
            </button>
          </div>
          <p className="small" style={{ marginTop: 14 }}>The key is bound to this device. Activation never sends any part of your letter.</p>
        </form>
      )}
    </Modal>
  );
}
