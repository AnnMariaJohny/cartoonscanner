// Demo mode for judges: no login, sample data, always uses the fake backend (never the real one).
import { seedDemo } from '../api/mock';

const KEY = 'demo';

export const isDemo = () => localStorage.getItem(KEY) === '1';

export function enterDemoFlags() {
  localStorage.setItem(KEY, '1');
  localStorage.setItem('token', 'demo-token');
  localStorage.setItem('user', 'ANMOL (Demo)');
  localStorage.setItem('pcsPlanned', '6'); // small cartons so a demo carton is quick to fill
}

export function ensureDemoReady(forceReset = false) {
  const alreadyDemo = isDemo() && Boolean(localStorage.getItem('mockDb'));
  enterDemoFlags();
  if (forceReset || !alreadyDemo) {
    seedDemo();
  }
}

export function clearDemoFlags() {
  localStorage.removeItem(KEY);
}
