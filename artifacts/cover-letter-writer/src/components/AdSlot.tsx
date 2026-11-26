import { useState } from 'react';
import { adConfig } from '@/lib/backend';

/** Only mounted for Free users; the ad script stays in an opaque sandboxed frame. */
export function AdSlot() {
  const [consent, setConsent] = useState(false);
  if (!adConfig) return null;
  const src = `${import.meta.env.BASE_URL}ad-frame.html#client=${encodeURIComponent(adConfig.client)}&slot=${encodeURIComponent(adConfig.slot)}`;
  return (
    <aside className="ad-box" aria-label="Advertisement" data-testid="container-ad">
      <div className="lab">Sponsored</div>
      {consent ? (
        <iframe
          title="Advertisement"
          src={src}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          loading="lazy"
          data-testid="frame-ad"
        />
      ) : (
        <>
          <p>The free version is supported by one ad. It loads in an isolated frame that cannot see your letter. Nothing loads until you agree.</p>
          <button className="btn btn-sm" onClick={() => setConsent(true)} data-testid="button-ad-consent">Show ad</button>
        </>
      )}
    </aside>
  );
}
