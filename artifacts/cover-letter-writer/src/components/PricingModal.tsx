import { useEffect, useState } from 'react';
import { MessageCircle, WifiOff } from 'lucide-react';
import { Modal } from './Modal';
import { configured, getWhatsAppNumber } from '@/lib/backend';

type Purpose = 'purchase' | 'device-reset';
export function PricingModal({ open, onClose, purpose = 'purchase' }: { open: boolean; onClose: () => void; purpose?: Purpose }) {
  const [number, setNumber] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true); setFailed(false);
    if (!configured) { setNumber(null); setLoading(false); return; }
    getWhatsAppNumber().then((value) => { if (active) setNumber(value?.trim() || null); })
      .catch(() => { if (active) { setNumber(null); setFailed(true); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open]);
  const digits = number?.replace(/\D/g, '');
  const requestText = purpose === 'device-reset'
    ? 'Hi, I changed phones and need my Cover Letter App Pro Key device lock reset.'
    : "Hi, I'd like to get a Pro Key for the Cover Letter App (1 Month K15 / 3 Months K21).";
  const href = digits ? `https://wa.me/${digits}?text=${encodeURIComponent(requestText)}` : null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={purpose === 'device-reset' ? 'Reset Pro device lock' : 'See what Pro unlocks'}
      description={purpose === 'device-reset'
        ? 'Contact the administrator to move your key to a new phone. Do not send your letter.'
        : 'Free includes public vacancies, up to four title-only previews, and unlimited drafting. Pro adds vacancy autofill, full details for all active Pro-only vacancies, unlimited PDF downloads, and unlimited copy/paste.'}
    >
      {purpose === 'purchase' && <div className="pricing-options">
        <div className="price-option"><span><strong>K15</strong><span>1 month · K15 total</span></span></div>
        <div className="price-option"><span><strong>K21</strong><span>3 months · K7/month · K21 total</span></span></div>
        <div className="pro-benefits" data-testid="text-pro-benefits">
          <strong>Pro includes</strong>
          <ul>
            <li>Full details for all active Pro-only vacancies (Free sees up to four title-only previews)</li>
            <li>Autofill company name, listing location as company address, and job title into your letter</li>
            <li>Extra quick-insert phrases</li>
            <li>Unlimited copy/paste actions</li>
            <li>An ad-free workspace</li>
            <li>Unlimited PDF downloads</li>
          </ul>
          <p>Free users can draft and edit as many letters as they need.</p>
        </div>
      </div>}
      {!configured ? <div className="alert info"><WifiOff size={18} />Pricing contact is unavailable while the service is disconnected.</div>
        : loading ? <div className="skel" style={{ height: 48, marginTop: 12 }} aria-label="Loading WhatsApp contact" />
          : href ? <a className="btn btn-primary btn-block" href={href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" data-testid="link-get-pro-key"><MessageCircle size={18} />{purpose === 'device-reset' ? 'Contact admin on WhatsApp' : 'Get Pro Key on WhatsApp'}</a>
            : <div className="alert info" role="status">{failed ? 'The WhatsApp contact could not be loaded. Please try again later.' : 'Pro key requests are not available yet. The WhatsApp number has not been set by the administrator.'}</div>}
      <p className="small" style={{ marginTop: 12 }}>{purpose === 'device-reset' ? 'The message contains only a device-reset request, not your activation key or letter.' : 'The message lists both plans and asks for payment details. No letter content is shared.'}</p>
    </Modal>
  );
}
