import { NavLink, useLocation } from 'react-router-dom';

const MAIN_ITEMS = [
  { path: '/plan', label: '1 Plan' },
  { path: '/scan', label: '2-4 Carton Scanning' },
  { path: '/labels', label: '5 Labels' },
  { path: '/report', label: '6 Report' },
];

const DEMO_ITEMS = [
  { path: '/demo', label: 'Demo Hub', end: true },
  { path: '/demo/login', label: 'Login' },
  { path: '/demo/plan', label: '1 Plan' },
  { path: '/demo/scan', label: '2-4 Carton Scanning' },
  { path: '/demo/labels', label: '5 Labels' },
  { path: '/demo/label', label: 'Print Label' },
  { path: '/demo/report', label: '6 Report' },
];

export default function StepBar() {
  const { pathname } = useLocation();
  const inDemo = pathname.startsWith('/demo');

  if (inDemo) {
    return (
      <nav className="stepbar" aria-label="Demo pages">
        {DEMO_ITEMS.map((s) => (
          <NavLink key={s.path} to={s.path} end={s.end}>
            {s.label}
          </NavLink>
        ))}
      </nav>
    );
  }

  return (
    <nav className="stepbar" aria-label="Steps">
      {MAIN_ITEMS.map((s) => (
        <NavLink key={s.path} to={s.path}>
          {s.label}
        </NavLink>
      ))}
    </nav>
  );
}
