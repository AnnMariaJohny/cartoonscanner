// The carton being packed on the Carton Scanning screen (Dev 2's design, on the v2 contract).
// - Keeps the latest state in a ref, so fast back-to-back scans never see stale data.
// - Saved in sessionStorage, so a page refresh mid-carton loses nothing.
// - Tied to one planning: choosing another planning starts a fresh session.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { OuterCarton, PriceTag, ScanError } from '../types';
import type { ScanSource } from '../components/ScannerInput';
import { makeId } from '../utils/barcode';

export interface ScanLog {
  scanId: string;
  seq: number;
  barcode: string;
  ok: boolean;
  error?: ScanError;
  message: string;
  removed?: boolean; // tag taken out again in remove mode / undo
  at: string; // ISO time
  source: ScanSource;
}

export interface WrongPick {
  barcode: string;
  error: ScanError;
  supervisor: string;
  at: string;
}

export interface CartonSetup {
  cartonType: string; // code, e.g. 'BDCM1'
  length: number;
  width: number;
  height: number;
  pcsPlanned: number;
}

interface State {
  planningNo: string;
  carton: OuterCarton | null;
  tags: PriceTag[]; // accepted price tags in this carton
  log: ScanLog[]; // every tag scan, newest last
  wrongPicks: WrongPick[];
  locked: ScanLog | null; // critical error waiting for a supervisor
  setup: CartonSetup;
  requestId: string; // reused when Save is retried
}

const KEY = 'scanSession';
const lastPcs = () => Number(localStorage.getItem('pcsPlanned')) || 0;
const fresh = (planningNo: string, setup?: CartonSetup): State => ({
  planningNo,
  carton: null,
  tags: [],
  log: [],
  wrongPicks: [],
  locked: null,
  setup: setup ?? { cartonType: '', length: 0, width: 0, height: 0, pcsPlanned: lastPcs() },
  requestId: makeId(),
});

function load(): State {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as State;
  } catch {
    /* ignore */
  }
  return fresh('');
}

interface Session extends State {
  get: () => State; // always the latest state (use inside async scan handlers)
  begin: (planningNo: string) => void; // call on mount; resets if the planning changed
  setCarton: (c: OuterCarton) => void;
  setSetup: (s: Partial<CartonSetup>) => void;
  addTag: (tag: PriceTag, source: ScanSource) => ScanLog;
  reject: (barcode: string, error: ScanError, source: ScanSource) => ScanLog;
  unlock: (supervisor: string) => void; // after the supervisor password is accepted
  removeTag: (barcode: string) => boolean;
  undoLast: () => PriceTag | null;
  nextCarton: () => void; // after Save, or to cancel the current carton
}

const makeLog = (seq: number, barcode: string, source: ScanSource, ok: boolean, message: string, error?: ScanError): ScanLog => ({
  scanId: makeId(), seq, barcode, ok, error, message, at: new Date().toISOString(), source,
});

/** Marks the newest accepted log entry for this barcode as removed. */
function markRemoved(log: ScanLog[], barcode: string) {
  const i = log.map((l) => l.ok && !l.removed && l.barcode === barcode).lastIndexOf(true);
  return i < 0 ? log : log.map((l, j) => (j === i ? { ...l, removed: true } : l));
}

const Ctx = createContext<Session | null>(null);

export function ScanSessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(load);
  const ref = useRef(state);

  const commit = useCallback((next: State) => {
    ref.current = next;
    setState(next);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, []);

  const get = useCallback(() => ref.current, []);

  const begin = useCallback(
    (planningNo: string) => {
      const setup = { ...ref.current.setup, pcsPlanned: ref.current.setup.pcsPlanned || lastPcs() };
      if (ref.current.planningNo !== planningNo) commit(fresh(planningNo, setup));
    },
    [commit],
  );

  const setCarton = useCallback(
    (carton: OuterCarton) => commit({ ...fresh(ref.current.planningNo, ref.current.setup), carton }),
    [commit],
  );

  const setSetup = useCallback(
    (s: Partial<CartonSetup>) => {
      const setup = { ...ref.current.setup, ...s };
      if (s.pcsPlanned !== undefined) localStorage.setItem('pcsPlanned', String(s.pcsPlanned));
      commit({ ...ref.current, setup });
    },
    [commit],
  );

  const addTag = useCallback(
    (tag: PriceTag, source: ScanSource) => {
      const cur = ref.current;
      const log = makeLog(cur.log.length + 1, tag.barcode, source, true, 'OK');
      commit({ ...cur, tags: [...cur.tags, tag], log: [...cur.log, log] });
      return log;
    },
    [commit],
  );

  const reject = useCallback(
    (barcode: string, error: ScanError, source: ScanSource) => {
      const cur = ref.current;
      const log = makeLog(cur.log.length + 1, barcode, source, false, error.message, error);
      commit({ ...cur, log: [...cur.log, log], locked: error.severity === 'critical' ? log : cur.locked });
      return log;
    },
    [commit],
  );

  const unlock = useCallback(
    (supervisor: string) => {
      const cur = ref.current;
      if (!cur.locked?.error) return;
      const pick: WrongPick = { barcode: cur.locked.barcode, error: cur.locked.error, supervisor, at: new Date().toISOString() };
      commit({ ...cur, locked: null, wrongPicks: [...cur.wrongPicks, pick] });
    },
    [commit],
  );

  const removeTag = useCallback(
    (barcode: string) => {
      const cur = ref.current;
      if (!cur.tags.some((t) => t.barcode === barcode)) return false;
      commit({ ...cur, tags: cur.tags.filter((t) => t.barcode !== barcode), log: markRemoved(cur.log, barcode) });
      return true;
    },
    [commit],
  );

  const undoLast = useCallback(() => {
    const cur = ref.current;
    const last = cur.tags[cur.tags.length - 1];
    if (!last) return null;
    commit({ ...cur, tags: cur.tags.slice(0, -1), log: markRemoved(cur.log, last.barcode) });
    return last;
  }, [commit]);

  const nextCarton = useCallback(() => commit(fresh(ref.current.planningNo, ref.current.setup)), [commit]);

  const value = useMemo<Session>(
    () => ({ ...state, get, begin, setCarton, setSetup, addTag, reject, unlock, removeTag, undoLast, nextCarton }),
    [state, get, begin, setCarton, setSetup, addTag, reject, unlock, removeTag, undoLast, nextCarton],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useScanSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useScanSession must be inside ScanSessionProvider');
  return v;
}
