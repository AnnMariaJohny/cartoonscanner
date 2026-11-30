import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ensureDemoReady, isDemo } from '../utils/demo';
import { useWorkflow } from '../state/WorkflowContext';
import { useScanSession } from '../state/ScanSession';
import { api } from '../api';

function getTipsForPath(pathname: string) {
  if (pathname.startsWith('/demo/login')) {
    return (
      <ol className="demo-tips">
        <li>You are viewing the <b>Login</b> page inside Sample Demo with realistic baniyan &amp; barcode photography.</li>
        <li>Click <b>Fill Demo Operator</b> or enter any username (3+ chars) and valid password to sign into <b>1 Plan</b>.</li>
      </ol>
    );
  }
  if (pathname.includes('/plan')) {
    return (
      <ol className="demo-tips">
        <li>Select planning <code>202600001</code> or <code>202600002</code> on the left to inspect folded garment &amp; carton details.</li>
        <li>Click <b>Start carton scanning</b> to jump straight into Step 2-4 with realistic baniyan tag previews.</li>
      </ol>
    );
  }
  if (pathname.includes('/labels')) {
    return (
      <ol className="demo-tips">
        <li>Filter saved cartons by Carton No (e.g. <code>CTN-10001</code>) and click <b>Reprint</b> or <b>Preview label</b>.</li>
      </ol>
    );
  }
  if (pathname.includes('/label')) {
    return (
      <ol className="demo-tips">
        <li>Switch between <code>100 × 150 mm</code> and <code>100 × 100 mm</code> thermal sticker formats and preview the live CODE128 label.</li>
        <li>Click <b>Print label</b> to test thermal print output (background &amp; header hide automatically when printing).</li>
      </ol>
    );
  }
  if (pathname.includes('/report')) {
    return (
      <ol className="demo-tips">
        <li>Inspect total packed cartons, baniyan pieces packed, scan errors, and export a <b>CSV</b> or <b>Print report</b>.</li>
      </ol>
    );
  }
  if (pathname === '/demo') {
    return (
      <ol className="demo-tips">
        <li>Every screen of Carton Scanner has its own separate interactive page inside Sample Demo below.</li>
        <li>Pick any screen card to explore the realistic baniyan, kraft carton, and barcode experience.</li>
      </ol>
    );
  }
  return (
    <ol className="demo-tips">
      <li>Scan screen: click <b>New carton</b> in the test box (or type <code>BOX-1</code> + Enter).</li>
      <li>Click <b>+ valid tag</b> 6 times (or type <code>8901230001</code>…) to watch live folded baniyan pieces &amp; barcode hangtags fill in.</li>
      <li>Try <b>Duplicate</b>, <b>Wrong barcode</b>, or <b>Size mismatch</b> (supervisor <b>Kamal</b>, password <code>1234</code>).</li>
      <li>At 6 of 6, click <b>Save carton</b>, then inspect <b>5 Labels</b>, <b>Print Label</b>, and <b>6 Report</b>.</li>
    </ol>
  );
}

/** Shown under the header in demo mode: page-specific help, demo hub link, reset and exit. */
export default function DemoBanner({ onExit }: { onExit: () => void }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { setPlanning } = useWorkflow();
  const { begin, setSetup } = useScanSession();
  const [open, setOpen] = useState(true);
  const inDemoRoutes = pathname.startsWith('/demo');

  if (!isDemo() && !inDemoRoutes) return null;

  const resetDemo = async () => {
    ensureDemoReady(true);
    begin('');
    setSetup({ pcsPlanned: 6 });
    const p = await api.getPlanning('202600001');
    setPlanning(p);
    navigate('/demo');
  };

  return (
    <div className="demo-banner no-print" role="region" aria-label="Demo help">
      <div className="demo-row">
        <strong>Sample Demo</strong>
        <span>Interactive offline demo — realistic baniyan &amp; barcode workflow across every separate screen.</span>
        <span className="demo-actions">
          {!pathname.endsWith('/demo') && (
            <Link className="demo-pill-link" to="/demo">
              All Demo Pages
            </Link>
          )}
          <button type="button" onClick={() => setOpen((o) => !o)}>
            {open ? 'Hide tips' : 'Show tips'}
          </button>
          <button type="button" onClick={resetDemo}>
            Reset demo
          </button>
          <button type="button" onClick={onExit}>
            Exit demo
          </button>
        </span>
      </div>
      {open && getTipsForPath(pathname)}
    </div>
  );
}
