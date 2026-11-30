// All business rules + routing. No AWS code in here: it talks to a Store, so the same code
// runs in Lambda (DynamoStore) and in the local server / tests (MemoryStore).
import bcrypt from 'bcryptjs';
import type { Store } from './store';
import type { PriceTagRecord } from './records';
import type {
  CartonLabel, OuterScanResult, Planning, Report, SaveCartonInput, ScanErrorCode,
  ScanSeverity, ScannedCarton, TagScanResult,
} from './types';

export interface Config {
  /** true = accept unknown outer cartons / price tags with sample rules (first deploy, demos).
   *  false = only barcodes loaded in the OuterCartons / PriceTags tables are valid. */
  demoData: boolean;
}

export interface ApiRequest { method: string; path: string; body?: string; user: string }
export interface ApiResponse { status: number; body: unknown }

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const MSG = {
  alreadyCarton: 'Already Scanned Carton',
  contract: 'Contract mismatch',
  unknownCarton: 'Carton barcode not found',
  dupTag: 'Duplicate Price Tag',
  wrongTag: 'Length Mismatch, Wrong Price Tag Barcode Scanned',
  over: 'PCS count inside the Box will exceed the limit',
  size: 'Size mismatch',
  item: 'Item mismatch',
};
const MAX_TAGS_PER_CARTON = 95; // DynamoDB transactions hold 100 items
const MAX_FAILED_PASSWORDS = 5;
const LOCK_MS = 5 * 60 * 1000;

// ---------- small validators (400 with a readable message) ----------
function str(v: unknown, name: string, max = 200): string {
  if (typeof v !== 'string' || !v.trim()) throw new HttpError(400, `${name} is required`);
  const s = v.trim();
  if (s.length > max) throw new HttpError(400, `${name} is too long`);
  return s;
}
function posInt(v: unknown, name: string, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > max) throw new HttpError(400, `${name} must be a whole number from 1 to ${max}`);
  return v;
}
function obj(v: unknown, name: string): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new HttpError(400, `${name} is required`);
  return v as Record<string, unknown>;
}
function parseBody(raw: string | undefined): Record<string, unknown> {
  if (!raw) return {};
  try { return obj(JSON.parse(raw), 'Request body'); } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, 'Request body must be valid JSON');
  }
}

export function createApp(store: Store, config: Config, now: () => Date = () => new Date()) {
  const mustPlanning = async (no: string): Promise<Planning> => {
    const p = await store.getPlanning(no);
    if (!p) throw new HttpError(404, 'Planning not found');
    return p;
  };

  async function failScan(
    planningNo: string, user: string, barcode: string, code: ScanErrorCode, severity: ScanSeverity, message: string,
  ) {
    await store.logScanError(planningNo, { code, severity, barcode, operator: user });
    return { ok: false as const, error: { code, severity, message } };
  }

  /** Size/ID/contract of an outer carton: from the OuterCartons table, or sample data in demo mode. */
  async function lookupOuter(planning: Planning, barcode: string) {
    const rec = await store.getOuter(barcode);
    if (rec?.contract && rec.size && rec.id) return { contract: rec.contract, size: rec.size, id: rec.id };
    if (config.demoData) {
      return { contract: barcode === 'OTHERCONTRACT' ? 'OTHER-CONTRACT' : planning.contract, size: '064', id: '20006' };
    }
    return null;
  }

  /** Item/size/id of a price tag: from the PriceTags table, or sample rules in demo mode. */
  async function resolveTag(planning: Planning, carton: { size: string; id: string }, barcode: string): Promise<PriceTagRecord | null> {
    const rec = await store.getPriceTag(barcode);
    if (rec) return rec;
    if (!config.demoData || !barcode.startsWith('8901230')) return null;
    if (barcode.endsWith('X')) return { barcode, item: planning.itemNo, size: '999', id: carton.id };
    if (barcode.endsWith('Y')) return { barcode, item: 'OTHER-ITEM', size: carton.size, id: carton.id };
    return { barcode, item: planning.itemNo, size: carton.size, id: carton.id };
  }

  // ---------- 6. scan outer carton ----------
  async function scanOuterCarton(body: Record<string, unknown>, user: string): Promise<OuterScanResult> {
    const barcode = str(body.barcode, 'barcode', 100);
    const planning = await mustPlanning(str(body.planningNo, 'planningNo', 50));
    const fail = (code: ScanErrorCode, message: string) => failScan(planning.planningNo, user, barcode, code, 'simple', message);

    if ((await store.getCartonByOuter(barcode)) || (config.demoData && barcode === 'ALREADY1')) return fail('ALREADY_SCANNED_CARTON', MSG.alreadyCarton);
    const outer = await lookupOuter(planning, barcode);
    if (!outer) return fail('WRONG_BARCODE', MSG.unknownCarton);
    if (outer.contract !== planning.contract) return fail('CONTRACT_MISMATCH', MSG.contract);
    return { ok: true, carton: { barcode, size: outer.size, id: outer.id, boxSerialNo: planning.cartonsScanned + 1 } };
  }

  // ---------- 7. scan price tag ----------
  async function scanPriceTag(body: Record<string, unknown>, user: string): Promise<TagScanResult> {
    const barcode = str(body.barcode, 'barcode', 100);
    const c = obj(body.carton, 'carton');
    const carton = { barcode: str(c.barcode, 'carton.barcode', 100), size: str(c.size, 'carton.size', 20), id: str(c.id, 'carton.id', 50) };
    if (!Array.isArray(body.existing) || body.existing.length > 500) throw new HttpError(400, 'existing must be a list of tags');
    const existing = new Set(body.existing.map((t) => str(obj(t, 'existing tag').barcode, 'existing tag barcode', 100)));
    const pcsPlanned = posInt(body.pcsPlanned, 'pcsPlanned', 1000);

    let planning: Planning | null = null;
    if (body.planningNo !== undefined) planning = await mustPlanning(str(body.planningNo, 'planningNo', 50));
    else {
      const outer = await store.getOuter(carton.barcode);
      const list = outer?.contract ? await store.findPlanningsByContract(outer.contract) : [];
      if (list.length === 1) planning = list[0];
    }
    if (!planning) throw new HttpError(400, 'planningNo is required');
    const fail = (code: ScanErrorCode, severity: ScanSeverity, message: string) =>
      failScan(planning!.planningNo, user, barcode, code, severity, message);

    if (existing.has(barcode) || (await store.getTagOwner(barcode))) return fail('DUPLICATE_TAG', 'simple', MSG.dupTag);
    const tag = await resolveTag(planning, carton, barcode);
    if (!tag) return fail('WRONG_BARCODE', 'simple', MSG.wrongTag);
    if (existing.size >= pcsPlanned) return fail('OVER_SCANNED', 'simple', MSG.over);
    if (tag.size !== carton.size) return fail('SIZE_MISMATCH', 'critical', MSG.size);
    if (tag.item !== planning.itemNo) return fail('ITEM_MISMATCH', 'critical', MSG.item);
    return { ok: true, tag: { barcode, item: tag.item, size: tag.size, id: tag.id } };
  }

  // ---------- 8. verify supervisor ----------
  const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);
  async function verifySupervisor(body: Record<string, unknown>, user: string) {
    const id = str(body.supervisorId, 'supervisorId', 50);
    const password = str(body.password, 'password', 200);
    const sup = await store.getSupervisor(id);
    if (!sup) { await bcrypt.compare(password, DUMMY_HASH); return { ok: false }; }

    const t = now().getTime();
    if (sup.lockedUntil > t) {
      return { ok: false, locked: true, message: `Too many wrong passwords. Try again in ${Math.ceil((sup.lockedUntil - t) / 60000)} min.` };
    }
    if (!(await bcrypt.compare(password, sup.passwordHash))) {
      const n = sup.failedAttempts + 1;
      if (n >= MAX_FAILED_PASSWORDS) await store.setSupervisorState(id, 0, t + LOCK_MS);
      else await store.setSupervisorState(id, n, 0);
      return { ok: false };
    }
    if (sup.failedAttempts > 0 || sup.lockedUntil > 0) await store.setSupervisorState(id, 0, 0);
    // Optional audit trail: who approved which wrong tag.
    if (typeof body.barcode === 'string' && typeof body.planningNo === 'string' && (await store.getPlanning(body.planningNo))) {
      await store.logApproval(body.planningNo, {
        barcode: body.barcode.slice(0, 100), code: typeof body.code === 'string' ? body.code.slice(0, 50) : '', supervisorId: id, operator: user,
      });
    }
    return { ok: true };
  }

  // ---------- 9. save carton ----------
  const publicCarton = (c: { cartonNo: string; size: string; cartonType: string; length: number; width: number; height: number; packQty: number; packTime: string }): ScannedCarton => ({
    cartonNo: c.cartonNo, optionSize: c.size, cartonType: c.cartonType, length: c.length, width: c.width, height: c.height, packQty: c.packQty, packTime: c.packTime,
  });

  async function saveCarton(pathPlanningNo: string, body: Record<string, unknown>, user: string): Promise<ScannedCarton> {
    const input = body as unknown as SaveCartonInput;
    const requestId = str(input.requestId, 'requestId', 100);

    // 1. idempotent: same requestId = same carton, nothing new saved
    const repeat = await store.getSaveRequest(requestId);
    if (repeat) return publicCarton(repeat);

    if (str(input.planningNo, 'planningNo', 50) !== pathPlanningNo) throw new HttpError(400, 'planningNo in the body does not match the URL');
    const planning = await mustPlanning(pathPlanningNo);
    const outerBarcode = str(input.outerBarcode, 'outerBarcode', 100);
    const pcsPlanned = posInt(input.pcsPlanned, 'pcsPlanned', 1000);
    if (!Array.isArray(input.tags) || input.tags.length === 0) throw new HttpError(400, 'Scan at least one price tag before saving');
    if (input.tags.length > pcsPlanned) throw new HttpError(400, 'More price tags than PCS Planned');
    if (input.tags.length > MAX_TAGS_PER_CARTON) throw new HttpError(400, `A carton can hold at most ${MAX_TAGS_PER_CARTON} price tags`);

    // carton type and size
    const typeCode = str(input.cartonType, 'cartonType', 50);
    const type = (await store.listCartonTypes()).find((t) => t.code === typeCode);
    if (!type) throw new HttpError(400, 'Unknown carton type');
    const dims = typeCode === 'OTHER'
      ? { length: posInt(input.length, 'length', 500), width: posInt(input.width, 'width', 500), height: posInt(input.height, 'height', 500) }
      : { length: type.length, width: type.width, height: type.height };

    // outer carton must be valid and not already saved
    if (await store.getCartonByOuter(outerBarcode)) throw new HttpError(409, 'This outer carton is already saved');
    const outer = await lookupOuter(planning, outerBarcode);
    if (!outer) throw new HttpError(422, MSG.unknownCarton + ': ' + outerBarcode);
    if (outer.contract !== planning.contract) throw new HttpError(422, MSG.contract + ': ' + outerBarcode);

    // 4. re-check every tag on the server (never trust the client's item/size/id)
    const seen = new Set<string>();
    const tags: PriceTagRecord[] = [];
    for (const raw of input.tags) {
      const barcode = str(obj(raw, 'tag').barcode, 'tag barcode', 100);
      if (seen.has(barcode)) throw new HttpError(422, `${MSG.dupTag}: ${barcode}`);
      seen.add(barcode);
      if (await store.getTagOwner(barcode)) throw new HttpError(409, `Price tag ${barcode} is already in another saved carton`);
      const tag = await resolveTag(planning, outer, barcode);
      if (!tag) throw new HttpError(422, `${MSG.wrongTag}: ${barcode}`);
      if (tag.size !== outer.size) throw new HttpError(422, `${MSG.size}: ${barcode}`);
      if (tag.item !== planning.itemNo) throw new HttpError(422, `${MSG.item}: ${barcode}`);
      tags.push(tag);
    }

    const result = await store.commitCarton({
      carton: {
        requestId, planningNo: planning.planningNo, outerBarcode, size: outer.size, id: outer.id, cartonType: typeCode, ...dims,
        packQty: tags.length, packTime: now().toISOString(), operator: user,
      },
      tags,
    });
    if (result.kind === 'conflict') throw new HttpError(409, result.message);
    return publicCarton(result.carton);
  }

  // ---------- 11, 12 ----------
  async function getLabel(cartonNo: string): Promise<CartonLabel> {
    const c = await store.getCarton(cartonNo);
    if (!c) throw new HttpError(404, `Carton ${cartonNo} not found`);
    const p = await mustPlanning(c.planningNo);
    return { cartonNo, barcode: c.outerBarcode, contract: p.contract, itemNo: p.itemNo, size: c.size, id: c.id, packQty: c.packQty, packTime: c.packTime, boxSerialNo: c.boxSerialNo };
  }

  async function getReport(planningNo: string): Promise<Report> {
    const p = await mustPlanning(planningNo);
    const cartons = await store.listCartons(planningNo);
    return {
      planningNo, planned: p.boxesPlan, cartonsSaved: cartons.length,
      scanned: cartons.reduce((n, c) => n + c.packQty, 0), errors: await store.countErrors(planningNo),
    };
  }

  // ---------- router ----------
  async function route(req: ApiRequest): Promise<unknown> {
    const m = req.method.toUpperCase();
    const seg = req.path.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { throw new HttpError(400, 'Bad URL'); } });
    const [a, b, c] = seg;
    const isGet = m === 'GET';
    const isPost = m === 'POST';

    if (isGet && a === 'plannings' && seg.length === 1) return store.listPlannings();
    if (isGet && a === 'plannings' && seg.length === 2) return mustPlanning(b);
    if (isGet && a === 'plannings' && seg.length === 3 && c === 'cartons') {
      await mustPlanning(b);
      return (await store.listCartons(b)).map(publicCarton);
    }
    if (isPost && a === 'plannings' && seg.length === 3 && c === 'cartons') return saveCarton(b, parseBody(req.body), req.user);
    if (isGet && a === 'plannings' && seg.length === 3 && c === 'report') return getReport(b);
    if (isGet && a === 'carton-types' && seg.length === 1) return store.listCartonTypes();
    if (isGet && a === 'supervisors' && seg.length === 1) return store.listSupervisors();
    if (isPost && a === 'supervisors' && b === 'verify' && seg.length === 2) return verifySupervisor(parseBody(req.body), req.user);
    if (isPost && a === 'scan' && b === 'outer-carton' && seg.length === 2) return scanOuterCarton(parseBody(req.body), req.user);
    if (isPost && a === 'scan' && b === 'price-tag' && seg.length === 2) return scanPriceTag(parseBody(req.body), req.user);
    if (isGet && a === 'cartons' && seg.length === 3 && c === 'label') return getLabel(b);
    throw new HttpError(404, 'Route not found');
  }

  return async function handle(req: ApiRequest): Promise<ApiResponse> {
    try {
      return { status: 200, body: await route(req) };
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, body: { message: e.message } };
      console.error(JSON.stringify({ level: 'error', msg: 'unhandled', path: req.path, error: e instanceof Error ? e.stack : String(e) }));
      return { status: 500, body: { message: 'Something went wrong on the server. Try again.' } };
    }
  };
}
