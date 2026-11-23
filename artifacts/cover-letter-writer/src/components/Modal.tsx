import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  wide?: boolean;
  variant?: 'dialog' | 'drawer';
  role?: 'dialog' | 'alertdialog';
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ open, onClose, title, description, children, wide, variant = 'dialog', role = 'dialog' }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const first = node?.querySelector<HTMLElement>('[data-autofocus]') ?? node?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === 'Tab' && node) {
        const els = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (!els.length) return;
        const a = els[0];
        const z = els[els.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      prev?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  const isDrawer = variant === 'drawer';
  return (
    <div className={`scrim${isDrawer ? ' drawer-scrim' : ''}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={ref}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className={isDrawer ? 'drawer' : `dialog${wide ? ' wide' : ''}`}
      >
        {isDrawer ? (
          <>
            <div className="drawer-head">
              <div style={{ flex: 1 }}>
                <h2 id={titleId} style={{ fontSize: 17, fontWeight: 700 }}>{title}</h2>
                {description && <p id={descId} className="small">{description}</p>}
              </div>
              <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close" data-testid="button-close-drawer"><X size={20} /></button>
            </div>
            <div className="drawer-body">{children}</div>
          </>
        ) : (
          <>
            <div className="dialog-head">
              <div>
                <h2 id={titleId}>{title}</h2>
                {description && <div id={descId} className="sub">{description}</div>}
              </div>
              <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close dialog" data-testid="button-close-dialog" style={{ marginTop: -8, marginRight: -8 }}><X size={20} /></button>
            </div>
            {children}
          </>
        )}
      </div>
    </div>
  );
}

interface ConfirmProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function Confirm({ open, title, message, confirmLabel, danger, busy, onConfirm, onCancel }: ConfirmProps) {
  return (
    <Modal open={open} onClose={onCancel} title={title} description={message} role="alertdialog">
      <div className="dialog-actions">
        <button className="btn" onClick={onCancel} data-autofocus data-testid="button-confirm-cancel">Cancel</button>
        <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy} data-testid="button-confirm-ok">
          {busy && <span className="spin" />}{confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
