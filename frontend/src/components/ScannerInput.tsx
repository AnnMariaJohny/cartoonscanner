// Input for handheld barcode scanners (merged Dev 2 + Dev 3).
// Scanners act like a keyboard: they type the code and press Enter (some send Tab).
// - Stays focused: takes focus back after every scan, after clicks on empty space and when
//   the tab/window becomes active again. Never steals focus from another field or open modal.
// - NEVER drops a scan: it hands every code to onScan straight away. If checks are slow,
//   the page queues them (see CartonScanning.tsx) so they are processed in order.
// - Cleans codes (control characters, spaces, "]C1" AIM prefix, optional prefix/suffix).
// - Reports whether the code came from a scanner (fast keys) or was typed by hand.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { cleanBarcode } from '../utils/barcode';

export type ScanSource = 'scanner' | 'manual';

interface Props {
  id: string;
  label: string;
  onScan: (code: string, source: ScanSource) => void;
  placeholder?: string;
  disabled?: boolean; // e.g. while a critical error waits for the supervisor
  busy?: boolean; // show "Checking..." while scans are being processed
  minLength?: number; // shorter codes are ignored (stray key presses)
  prefix?: string; // fixed text some scanners add before the code
  suffix?: string; // fixed text some scanners add after the code
}

const TYPING_FIELDS = 'input:not([type=checkbox]):not([type=radio]):not([type=button]), select, textarea, [contenteditable]';
const MAX_SCANNER_GAP_MS = 50; // scanners type a key every ~5-30 ms, people ~100+ ms

export default function ScannerInput({
  id, label, onScan, placeholder = 'Scan or type a barcode', disabled = false, busy = false,
  minLength = 3, prefix, suffix,
}: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const keyTimes = useRef<number[]>([]);
  const [focused, setFocused] = useState(false);

  const focus = useCallback(() => {
    if (disabled || !ref.current) return;
    const a = document.activeElement as HTMLElement | null;
    // Leave focus alone only while someone types in another field (PCS, dimensions, dropdowns).
    // After a button tap, take focus back, otherwise the next scan would "press" that button.
    const typingElsewhere = a && a !== ref.current && a.matches(TYPING_FIELDS);
    if (!typingElsewhere && !document.querySelector('[aria-modal="true"]')) ref.current.focus({ preventScroll: true });
  }, [disabled]);

  useEffect(() => {
    focus();
    const recover = () => window.setTimeout(focus, 0);
    document.addEventListener('click', recover);
    window.addEventListener('focus', recover);
    document.addEventListener('visibilitychange', recover);
    return () => {
      document.removeEventListener('click', recover);
      window.removeEventListener('focus', recover);
      document.removeEventListener('visibilitychange', recover);
    };
  }, [focus]);

  const submit = () => {
    const el = ref.current;
    if (!el || disabled) return;
    const code = cleanBarcode(el.value, prefix, suffix);
    const t = keyTimes.current;
    keyTimes.current = [];
    el.value = '';
    if (code.length < minLength) return;
    const avgGap = t.length >= 3 ? (t[t.length - 1] - t[0]) / (t.length - 1) : Infinity;
    onScan(code, avgGap <= MAX_SCANNER_GAP_MS ? 'scanner' : 'manual');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || (e.key === 'Tab' && e.currentTarget.value)) {
      e.preventDefault();
      submit();
    } else if (e.key === 'Escape') {
      e.currentTarget.value = '';
      keyTimes.current = [];
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      keyTimes.current = [];
    } else if (e.key.length === 1) {
      keyTimes.current.push(performance.now());
    }
  };

  const [chip, text] = disabled
    ? ['chip-error', 'Scanner locked']
    : busy
      ? ['chip-info', 'Checking...']
      : focused
        ? ['chip-ok', 'Scanner ready']
        : ['chip-warn', 'Click here to enable the scanner'];

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        ref={ref}
        id={id}
        type="text"
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          window.setTimeout(focus, 0);
        }}
      />
      <span className={'chip ' + chip} role="status" style={{ marginTop: 10 }} onClick={() => ref.current?.focus()}>
        {text}
      </span>
    </div>
  );
}
