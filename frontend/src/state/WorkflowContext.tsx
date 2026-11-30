// Only the selected planning is shared between pages.
// It is kept in sessionStorage so a page refresh does not lose it.
// The label tab does NOT use this: it loads everything from the API by carton number.
import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Planning } from '../types';

interface Workflow {
  planning: Planning | null;
  setPlanning: (p: Planning | null) => void;
}

const Ctx = createContext<Workflow | null>(null);
const KEY = 'planning';

function readStored(): Planning | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Planning) : null;
  } catch {
    return null;
  }
}

export function WorkflowProvider({ children }: { children: ReactNode }) {
  const [planning, setState] = useState<Planning | null>(readStored);

  const setPlanning = (p: Planning | null) => {
    if (p) sessionStorage.setItem(KEY, JSON.stringify(p));
    else sessionStorage.removeItem(KEY);
    setState(p);
  };

  return <Ctx.Provider value={{ planning, setPlanning }}>{children}</Ctx.Provider>;
}

export function useWorkflow() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWorkflow must be inside WorkflowProvider');
  return v;
}
