import { useEffect, useState } from 'react';
import { Navigate, Outlet, useNavigate } from 'react-router-dom';
import StepBar from './StepBar';
import OnlineBadge from '../components/OnlineBadge';
import DemoBanner from '../components/DemoBanner';
import { clearDemoFlags, ensureDemoReady } from '../utils/demo';
import { useWorkflow } from '../state/WorkflowContext';
import { useScanSession } from '../state/ScanSession';
import BrandMark from '../components/BrandMark';
import { api } from '../api';
import Spinner from '../components/Spinner';

/** Header + step bar for every page except Login and the label tab. Sends logged-out users to /login. */
export default function Layout() {
  const navigate = useNavigate();
  const { setPlanning } = useWorkflow();
  const { begin } = useScanSession();
  const user = localStorage.getItem('user');

  if (!localStorage.getItem('token')) return <Navigate to="/login" replace />;

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setPlanning(null);
    begin(''); // drop any half-scanned carton
    clearDemoFlags();
    navigate('/login', { replace: true });
  };

  return (
    <>
      <header className="app-header">
        <BrandMark compact />
        <StepBar />
        <div className="app-user">
          <OnlineBadge />
          <span className="operator-label">
            <span>Operator:</span> {user}
          </span>
          <button type="button" onClick={logout}>
            Log out
          </button>
        </div>
      </header>
      <DemoBanner onExit={logout} />
      <main className="app-main app-main-dashboard">
        <Outlet />
      </main>
    </>
  );
}

/** Layout for all separate /demo/* pages so every screen works standalone inside the sample demo. */
export function DemoLayout() {
  const navigate = useNavigate();
  const { planning, setPlanning } = useWorkflow();
  const { begin, setSetup } = useScanSession();
  const [ready, setReady] = useState(Boolean(planning));

  useEffect(() => {
    ensureDemoReady(false);
    if (planning) return;
    api
      .getPlanning('202600001')
      .then((p) => {
        setPlanning(p);
        begin(p.planningNo);
        setSetup({ pcsPlanned: 6 });
        setReady(true);
      })
      .catch(() => setReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const exitDemo = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setPlanning(null);
    begin('');
    clearDemoFlags();
    navigate('/login', { replace: true });
  };

  const user = localStorage.getItem('user') || 'ANMOL (Demo)';

  return (
    <>
      <header className="app-header no-print">
        <BrandMark compact />
        <StepBar />
        <div className="app-user">
          <OnlineBadge />
          <span className="operator-label">
            <span>Operator:</span> {user}
          </span>
          <button type="button" onClick={exitDemo}>
            Log out
          </button>
        </div>
      </header>
      <DemoBanner onExit={exitDemo} />
      <main className="app-main app-main-dashboard">
        {ready ? <Outlet /> : <Spinner text="Preparing sample demo..." />}
      </main>
    </>
  );
}
