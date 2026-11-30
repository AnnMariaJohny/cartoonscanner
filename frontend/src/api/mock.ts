// Fake backend. Data is kept in localStorage so the label tab
// (opened with window.open, which has its own memory) can see saved cartons.
//
// Test barcodes:
//   Outer carton: anything works. ALREADY1 -> Already Scanned Carton, OTHERCONTRACT -> Contract mismatch
//   Price tag: must start with 8901230. Ending in X -> critical Size mismatch, ending in Y -> critical Item mismatch
//   Supervisor password: 1234
import type {
  Planning,
  CartonType,
  OuterCarton,
  PriceTag,
  OuterScanResult,
  TagScanResult,
  ScanErrorCode,
  ScanSeverity,
  Supervisor,
  ScannedCarton,
  SaveCartonInput,
  CartonLabel,
  Report,
} from '../types';
import { passwordProblem, USERNAME_RULE } from '../utils/password';

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));

const KEY = 'mockDb';

interface SavedRow extends ScannedCarton {
  requestId?: string;
  barcode: string;
  planningNo: string;
  id: string;
  boxSerialNo: number;
}

interface Db {
  plannings: Planning[];
  saved: SavedRow[];
  outer: Record<string, { planningNo: string; size: string; id: string }>; // scanned, not yet saved
  errors: Record<string, number>; // scan errors per planning
}

const seed = (): Db => ({
  plannings: [
    { planningNo: '202600001', contract: 'MG8483351-01', itemNo: 'W54087', deliveryNo: 'D001',
      pcsPlanned: 20, cartonTypeName: 'Standard', boxesPlan: 20,
      plannedTime: '2026-01-27T10:54:00', cartonsTotal: 20, cartonsScanned: 0 },
    { planningNo: '202600002', contract: 'MG8483352-01', itemNo: 'W54090', deliveryNo: 'D002',
      pcsPlanned: 12, cartonTypeName: 'Standard', boxesPlan: 12,
      plannedTime: '2026-01-28T09:00:00', cartonsTotal: 12, cartonsScanned: 0 },
  ],
  saved: [],
  outer: {},
  errors: {},
});

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Db;
  } catch {
    /* corrupted: fall through to seed */
  }
  return seed();
}
function save(db: Db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

/** Clears all fake data. Handy in the console: `resetMock()` */
export function resetMock() {
  localStorage.removeItem(KEY);
}

/** Fresh sample data for the judges' demo: two cartons already packed in planning 202600001. */
export function seedDemo() {
  const db = seed();
  const now = Date.now();
  const tags = 6;
  [1, 2].forEach((n) => {
    db.saved.push({
      cartonNo: 'CTN-' + (10000 + n), optionSize: '064', cartonType: 'BDCM1', length: 60, width: 30, height: 40,
      packQty: tags, packTime: new Date(now - (3 - n) * 15 * 60000).toISOString(),
      barcode: 'DEMO-BOX-' + n, planningNo: '202600001', id: '20006', boxSerialNo: n,
    });
  });
  db.plannings[0].cartonsScanned = 2;
  db.errors['202600001'] = 2;
  save(db);
}

const cartonTypes: CartonType[] = [
  { code: 'BDCM1', label: 'BDCM1 (60X30X40)', length: 60, width: 30, height: 40 },
  { code: 'BDCM2', label: 'BDCM2 (40X30X40)', length: 40, width: 30, height: 40 },
  { code: 'OTHER', label: 'Other', length: 0, width: 0, height: 0 },
];
const supervisors: Supervisor[] = [
  { id: 'S1', name: 'Kamal' },
  { id: 'S2', name: 'Nimal' },
];

function fail(planningNo: string, code: ScanErrorCode, severity: ScanSeverity, message: string) {
  const db = load();
  db.errors[planningNo] = (db.errors[planningNo] ?? 0) + 1;
  save(db);
  return { ok: false, error: { code, severity, message } };
}

function findPlanning(db: Db, no: string) {
  const p = db.plannings.find((x) => x.planningNo === no);
  if (!p) throw new Error('Planning not found');
  return p;
}

export async function login(username: string, password: string) {
  await delay();
  if (!username || !password) throw new Error('Enter username and password');
  if (!USERNAME_RULE.test(username)) throw new Error('Username: 3-30 letters, numbers, dots, dashes or underscores');
  const problem = passwordProblem(password);
  if (problem) throw new Error('Password needs: ' + problem);
  return { token: 'mock-token', name: username };
}

export const listPlannings = async () => {
  await delay();
  return load().plannings;
};

export const getPlanning = async (no: string) => {
  await delay();
  return findPlanning(load(), no);
};

export const listCartonTypes = async () => {
  await delay(100);
  return [...cartonTypes];
};

export const listSupervisors = async () => {
  await delay(100);
  return [...supervisors];
};

export async function scanOuterCarton(barcode: string, planningNo: string): Promise<OuterScanResult> {
  await delay(150);
  const db = load();
  findPlanning(db, planningNo);
  if (barcode === 'ALREADY1' || db.saved.some((c) => c.barcode === barcode))
    return fail(planningNo, 'ALREADY_SCANNED_CARTON', 'simple', 'Already Scanned Carton');
  if (barcode === 'OTHERCONTRACT')
    return fail(planningNo, 'CONTRACT_MISMATCH', 'simple', 'Contract mismatch');

  const boxSerialNo = db.saved.filter((c) => c.planningNo === planningNo).length + 1;
  const carton: OuterCarton = { barcode, size: '064', id: '20006', boxSerialNo };
  db.outer[barcode] = { planningNo, size: carton.size, id: carton.id };
  save(db);
  return { ok: true, carton };
}

export async function scanPriceTag(
  barcode: string,
  carton: OuterCarton,
  existing: PriceTag[],
  pcsPlanned: number,
): Promise<TagScanResult> {
  await delay(100);
  const db = load();
  const planningNo = db.outer[carton.barcode]?.planningNo ?? '';
  const item = db.plannings.find((p) => p.planningNo === planningNo)?.itemNo ?? '';

  if (existing.some((t) => t.barcode === barcode))
    return fail(planningNo, 'DUPLICATE_TAG', 'simple', 'Duplicate Price Tag');
  if (!barcode.startsWith('8901230'))
    return fail(planningNo, 'WRONG_BARCODE', 'simple', 'Length Mismatch, Wrong Price Tag Barcode Scanned');
  if (existing.length >= pcsPlanned)
    return fail(planningNo, 'OVER_SCANNED', 'simple', 'PCS count inside the Box will exceed the limit');
  if (barcode.endsWith('X')) return fail(planningNo, 'SIZE_MISMATCH', 'critical', 'Size mismatch');
  if (barcode.endsWith('Y')) return fail(planningNo, 'ITEM_MISMATCH', 'critical', 'Item mismatch');

  return { ok: true, tag: { barcode, item, size: carton.size, id: carton.id } };
}

export async function verifySupervisor(supervisorId: string, password: string) {
  await delay();
  return { ok: supervisorId !== '' && password === '1234' };
}

export async function saveCarton(i: SaveCartonInput): Promise<ScannedCarton> {
  await delay();
  const db = load();
  const planning = findPlanning(db, i.planningNo);
  const repeat = db.saved.find((c) => c.requestId && c.requestId === i.requestId);
  if (repeat) return strip(repeat); // retried save: return the same carton, do not save twice
  if (i.tags.length === 0) throw new Error('Scan at least one price tag before saving');
  if (i.tags.length > i.pcsPlanned) throw new Error('More price tags than PCS Planned');
  if (db.saved.some((c) => c.barcode === i.outerBarcode)) throw new Error('Carton already saved');

  const outer = db.outer[i.outerBarcode] ?? { planningNo: i.planningNo, size: '064', id: '20006' };
  const row: SavedRow = {
    cartonNo: 'CTN-' + (10001 + db.saved.length),
    optionSize: outer.size,
    cartonType: i.cartonType,
    length: i.length,
    width: i.width,
    height: i.height,
    packQty: i.tags.length,
    packTime: new Date().toISOString(),
    requestId: i.requestId,
    barcode: i.outerBarcode,
    planningNo: i.planningNo,
    id: outer.id,
    boxSerialNo: db.saved.filter((c) => c.planningNo === i.planningNo).length + 1,
  };
  db.saved.push(row);
  delete db.outer[i.outerBarcode];
  planning.cartonsScanned += 1;
  save(db);

  return strip(row);
}

function strip(row: SavedRow): ScannedCarton {
  const { requestId: _r, barcode: _b, planningNo: _p, id: _id, boxSerialNo: _s, ...publicRow } = row;
  return publicRow;
}

export const listScannedCartons = async (planningNo: string): Promise<ScannedCarton[]> => {
  await delay();
  return load()
    .saved.filter((c) => c.planningNo === planningNo)
    .map(strip);
};

export async function getLabel(cartonNo: string): Promise<CartonLabel> {
  await delay();
  const db = load();
  const c = db.saved.find((x) => x.cartonNo === cartonNo);
  if (!c) throw new Error('Carton ' + cartonNo + ' not found');
  const p = findPlanning(db, c.planningNo);
  return {
    cartonNo,
    barcode: c.barcode,
    contract: p.contract,
    itemNo: p.itemNo,
    size: c.optionSize,
    id: c.id,
    packQty: c.packQty,
    packTime: c.packTime,
    boxSerialNo: c.boxSerialNo,
  };
}

export async function getReport(planningNo: string): Promise<Report> {
  await delay();
  const db = load();
  const p = findPlanning(db, planningNo);
  const mine = db.saved.filter((c) => c.planningNo === planningNo);
  return {
    planningNo,
    planned: p.boxesPlan,
    cartonsSaved: mine.length,
    scanned: mine.reduce((n, c) => n + c.packQty, 0),
    errors: db.errors[planningNo] ?? 0,
  };
}
