import { useEffect } from 'react';

/** Small message in the bottom-right corner. Hides itself after `ms`. */
export default function Toast({ message, type = 'ok', onDone, ms = 3000 }: {
  message: string;
  type?: 'ok' | 'error';
  onDone: () => void;
  ms?: number;
}) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, ms);
    return () => clearTimeout(t);
  }, [message, ms, onDone]);

  if (!message) return null;
  return (
    <div className={'toast bar bar-' + type} role={type === 'error' ? 'alert' : 'status'}>
      {message}
    </div>
  );
}
