import bcrypt from 'bcryptjs';
import { MemoryStore } from './memoryStore';
import { SEED_CARTON_TYPES, SEED_PLANNINGS, SEED_SUPERVISORS } from './seedData';

export function seededMemoryStore() {
  const store = new MemoryStore();
  for (const p of SEED_PLANNINGS) store.plannings.set(p.planningNo, { ...p });
  store.cartonTypes = SEED_CARTON_TYPES.map((t) => ({ ...t }));
  const passwordHash = bcrypt.hashSync('1234', 10);
  for (const s of SEED_SUPERVISORS) store.supervisors.set(s.id, { ...s, passwordHash, failedAttempts: 0, lockedUntil: 0 });
  return store;
}
