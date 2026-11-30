import { defineSuite } from './suite';
import { seededMemoryStore } from '../src/seedMemory';

defineSuite('MemoryStore', async () => ({ store: seededMemoryStore(), clock: { t: Date.now() } }));
