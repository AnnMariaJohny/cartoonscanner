import type { FeedbackKind } from '../hooks/useScanFeedback';

// Put inside a position:relative panel. New id = new animation, even for repeated scans.
export default function FlashOverlay({ flash }: { flash: { id: number; kind: FeedbackKind } | null }) {
  if (!flash) return null;
  return <div key={flash.id} className={`flash flash-${flash.kind}`} aria-hidden="true" />;
}
