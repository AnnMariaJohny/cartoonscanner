// Login page — editorial packing-studio composition matching reference design.
// Horizontal two-panel split: left scene photo, right curved white form panel.
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api';
import Button from '../components/Button';
import { PASSWORD_RULES, passwordProblem, USERNAME_RULE } from '../utils/password';
import { clearDemoFlags, ensureDemoReady } from '../utils/demo';
import BrandMark from '../components/BrandMark';
import { LoginArtwork } from '../components/PackArtwork';
import StepBar from '../layout/StepBar';

type Props = {
  demoMode?: boolean;
};

export default function Login({ demoMode = false }: Props) {
  const navigate = useNavigate();
  const [username, setUsername] = useState(demoMode ? 'ANMOL' : '');
  const [password, setPassword] = useState(demoMode ? 'Pack@2026' : '');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);

  if (!demoMode && localStorage.getItem('token')) return <Navigate to="/plan" replace />;

  const user = username.trim();
  const userOk = USERNAME_RULE.test(user);
  const passProblem = passwordProblem(password);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!userOk) return setError('Username: 3-30 letters, numbers, dots, dashes or underscores');
    if (passProblem) return setError('Password needs: ' + passProblem);
    setBusy(true);
    setError('');
    try {
      const r = await api.login(user, password);
      if (demoMode) {
        ensureDemoReady(false);
        localStorage.setItem('user', r.name);
        navigate('/demo/plan', { replace: true });
      } else {
        clearDemoFlags();
        localStorage.setItem('token', r.token);
        localStorage.setItem('user', r.name);
        navigate('/plan', { replace: true });
      }
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <>
      {demoMode && (
        <header className="app-header no-print">
          <BrandMark compact />
          <StepBar />
          <div className="app-user">
            <span className="chip chip-ok">
              <span className="status-dot" /> Demo Preview
            </span>
            <Link className="demo-pill-link" to="/demo">
              All Demo Pages
            </Link>
          </div>
        </header>
      )}
      <main className={'login-page' + (demoMode ? ' login-page-demo' : '')}>
        <section className="login-card">
          {/* Top bar: logo + tagline */}
          <header className="login-topbar">
            <BrandMark compact />
            <div className="login-tagline-wrap">
              <span className="login-tagline-rule" aria-hidden="true" />
              <span className="login-tagline">Scan · Verify · Pack</span>
            </div>
          </header>

          {/* Two-column split: left scene, right form */}
          <div className="login-split">
            {/* Left panel: scene photo + cursive text */}
            <div className="login-scene-panel">
              <div className="login-scene-img">
                <LoginArtwork />
              </div>
              <div className="login-copy">
                <p>
                  Smarter Packing.
                  <br /><em>A Better Tomorrow.</em>
                </p>
              </div>
            </div>

            {/* Right panel: form */}
            <div className="login-form-panel">
              <div className="login-heading">
                <h1>Welcome Back!</h1>
                <p className="subtitle">Sign in to continue with Carton Scanner</p>
              </div>
              <form onSubmit={submit} noValidate>
                <div className="login-field">
                  <label className="sr-only" htmlFor="user">
                    Username
                  </label>
                  <div className="login-input-wrap">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <circle cx="12" cy="8" r="4" />
                      <path d="M4 21c.8-4.1 3.5-6 8-6s7.2 1.9 8 6" />
                    </svg>
                    <input
                      id="user"
                      type="text"
                      autoComplete="username"
                      value={username}
                      maxLength={30}
                      placeholder="Username"
                      aria-invalid={tried && !userOk}
                      onChange={(e) => setUsername(e.target.value)}
                      autoFocus
                    />
                  </div>
                </div>
                <div className="login-field">
                  <label className="sr-only" htmlFor="pass">
                    Password
                  </label>
                  <div className="login-input-wrap password-input-wrap">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <rect x="5" y="10" width="14" height="11" rx="2" />
                      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                    </svg>
                    <input
                      id="pass"
                      type={show ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      maxLength={64}
                      placeholder="Password"
                      aria-invalid={tried && !!passProblem}
                      aria-describedby="pass-rules"
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="eye-button"
                      onClick={() => setShow((s) => !s)}
                      aria-pressed={show}
                      aria-label={show ? 'Hide password' : 'Show password'}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
                        <circle cx="12" cy="12" r="2.5" />
                      </svg>
                    </button>
                  </div>
                </div>
                <details className="password-help" id="pass-rules">
                  <summary>Password requirements</summary>
                  <ul className="rules" aria-label="Password rules">
                    {PASSWORD_RULES.map((r) => {
                      const ok = r.test(password);
                      return (
                        <li key={r.text} className={ok ? 'rule-ok' : tried ? 'rule-bad' : ''}>
                          <span aria-hidden="true">{ok ? '✓' : '•'}</span> {r.text}
                        </li>
                      );
                    })}
                  </ul>
                </details>
                {error && (
                  <p className="bar bar-error" role="alert">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={busy} style={{ marginTop: 14, width: '100%' }}>
                  {busy ? 'Signing in...' : 'Sign In'} <span aria-hidden="true">→</span>
                </Button>
              </form>
              <div className="login-ready-row">
                <span className="chip chip-ok ready-chip-inline">
                  <span className="status-dot" /> Scanner Ready
                </span>
              </div>
              {demoMode ? (
                <div className="login-demo-links">
                  <button
                    type="button"
                    className="demo-link"
                    onClick={() => {
                      setUsername('ANMOL');
                      setPassword('Pack@2026');
                    }}
                  >
                    Reset demo credentials
                  </button>
                  <button type="button" className="demo-link" onClick={() => navigate('/demo')}>
                    Back to Demo Hub
                  </button>
                </div>
              ) : (
                <button type="button" className="demo-link" onClick={() => navigate('/demo')}>
                  Try the sample demo
                </button>
              )}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
