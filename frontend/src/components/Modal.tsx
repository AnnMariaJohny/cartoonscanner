import { useEffect, useRef, type ReactNode } from 'react';
import Button from './Button';

/**
 * Centered dialog over a dark backdrop. Esc or Cancel calls onClose.
 * Pass onOk to show an OK button (e.g. supervisor password prompt).
 * Set dismissable={false} for critical scan locks so it cannot be closed without OK.
 */
export default function Modal({ open, title, onClose, onOk, okText = 'OK', okDisabled, dismissable = true, children }: {
  open: boolean;
  title: string;
  onClose: () => void;
  onOk?: () => void;
  okText?: string;
  okDisabled?: boolean;
  dismissable?: boolean;
  children?: ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  // Focus the first field once, when the dialog opens
  useEffect(() => {
    if (open) boxRef.current?.querySelector<HTMLElement>('input, select, button')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open || !dismissable) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, dismissable]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={() => dismissable && onClose()}>
      <div
        ref={boxRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="panel-title" id="modal-title">{title}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (onOk && !okDisabled) onOk();
          }}
        >
          <div className="panel-body">{children}</div>
          <div className="modal-actions">
            {dismissable && <Button variant="secondary" onClick={onClose}>Cancel</Button>}
            {onOk && <Button type="submit" disabled={okDisabled}>{okText}</Button>}
          </div>
        </form>
      </div>
    </div>
  );
}
