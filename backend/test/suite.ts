// The same behaviour tests run against MemoryStore (always) and DynamoStore (when DYNAMO_ENDPOINT is set).
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, type ApiResponse } from '../src/app';
import type { Store } from '../src/store';

type Factory = () => Promise<{ store: Store; clock: { t: number } }>;

export function defineSuite(name: string, factory: Factory) {
  describe(name, () => {
    let call: (method: string, path: string, body?: unknown) => Promise<ApiResponse & { body: any }>;
    let clock: { t: number };
    let store: Store;
    let n = 0;

    beforeEach(async () => {
      ({ store, clock } = await factory());
      const app = createApp(store, { demoData: true }, () => new Date(clock.t));
      call = (method, path, body) => app({ method, path, body: body === undefined ? undefined : JSON.stringify(body), user: 'op1' }) as any;
    });

    const PLAN = '202600001';
    const outerOk = async (barcode: string) => (await call('POST', '/scan/outer-carton', { barcode, planningNo: PLAN })).body;
    const tagScan = async (carton: any, barcode: string, existing: any[] = [], pcsPlanned = 3) =>
      (await call('POST', '/scan/price-tag', { barcode, carton, existing, pcsPlanned, planningNo: PLAN })).body;
    async function pack(outer: string, tagBarcodes: string[], requestId = 'req-' + ++n) {
      const o = (await outerOk(outer)).carton;
      const tags = [];
      for (const b of tagBarcodes) {
        const r = await tagScan(o, b, tags, tagBarcodes.length);
        assert.equal(r.ok, true, JSON.stringify(r));
        tags.push(r.tag);
      }
      return call('POST', `/plannings/${PLAN}/cartons`, {
        requestId, planningNo: PLAN, outerBarcode: outer, cartonType: 'BDCM1', length: 60, width: 30, height: 40,
        pcsPlanned: tagBarcodes.length, tags,
      });
    }

    it('lists plannings, carton types and supervisors (no password hashes)', async () => {
      const p = await call('GET', '/plannings');
      assert.equal(p.body.length, 2);
      const plan = (await call('GET', `/plannings/${PLAN}`)).body;
      assert.equal(plan.contract, 'MG8483351-01');
      assert.deepEqual([plan.deliveryNo, plan.pcsPlanned, plan.cartonTypeName], ['D001', 20, 'Standard']);
      const types = (await call('GET', '/carton-types')).body;
      assert.equal(types.at(-1).code, 'OTHER');
      const sups = await call('GET', '/supervisors');
      assert.deepEqual(Object.keys(sups.body[0]).sort(), ['id', 'name']);
    });

    it('full flow: scan, save, list, label, report', async () => {
      const o = await outerOk('BOX-1');
      assert.equal(o.ok, true);
      assert.deepEqual(o.carton, { barcode: 'BOX-1', size: '064', id: '20006', boxSerialNo: 1 });

      const saved = await pack('BOX-1', ['8901230011', '8901230012', '8901230013']);
      assert.equal(saved.status, 200);
      assert.equal(saved.body.cartonNo, 'CTN-10001');
      assert.equal(saved.body.packQty, 3);
      assert.equal(saved.body.optionSize, '064');
      assert.equal(saved.body.length, 60);

      assert.equal((await call('GET', `/plannings/${PLAN}`)).body.cartonsScanned, 1);
      const list = (await call('GET', `/plannings/${PLAN}/cartons`)).body;
      assert.equal(list.length, 1);
      assert.equal(list[0].cartonNo, 'CTN-10001');

      const label = (await call('GET', '/cartons/CTN-10001/label')).body;
      assert.deepEqual(
        { barcode: label.barcode, contract: label.contract, itemNo: label.itemNo, size: label.size, id: label.id, packQty: label.packQty, boxSerialNo: label.boxSerialNo },
        { barcode: 'BOX-1', contract: 'MG8483351-01', itemNo: 'W54087', size: '064', id: '20006', packQty: 3, boxSerialNo: 1 },
      );
      const second = (await outerOk('BOX-2')).carton;
      assert.equal(second.boxSerialNo, 2);

      const rep = (await call('GET', `/plannings/${PLAN}/report`)).body;
      assert.deepEqual(rep, { planningNo: PLAN, planned: 20, cartonsSaved: 1, scanned: 3, errors: 0 });
    });

    it('save is idempotent on requestId', async () => {
      const a = await pack('BOX-1', ['8901230021', '8901230022'], 'same-request');
      const again = await call('POST', `/plannings/${PLAN}/cartons`, {
        requestId: 'same-request', planningNo: PLAN, outerBarcode: 'BOX-1', cartonType: 'BDCM1', length: 60, width: 30, height: 40, pcsPlanned: 2,
        tags: [{ barcode: '8901230021' }, { barcode: '8901230022' }],
      });
      assert.equal(again.status, 200);
      assert.equal(again.body.cartonNo, a.body.cartonNo);
      assert.equal((await call('GET', `/plannings/${PLAN}/cartons`)).body.length, 1);
      assert.equal((await call('GET', `/plannings/${PLAN}`)).body.cartonsScanned, 1);
    });

    it('two cartons saved at the same time get different numbers and serials', async () => {
      const [a, b] = await Promise.all([
        pack('BOX-A', ['8901230031', '8901230032']),
        pack('BOX-B', ['8901230033', '8901230034']),
      ]);
      assert.equal(a.status, 200);
      assert.equal(b.status, 200);
      assert.notEqual(a.body.cartonNo, b.body.cartonNo);
      const list = (await call('GET', `/plannings/${PLAN}/cartons`)).body;
      assert.equal(list.length, 2);
      assert.equal((await call('GET', `/plannings/${PLAN}`)).body.cartonsScanned, 2);
      const serials = [(await call('GET', `/cartons/${a.body.cartonNo}/label`)).body.boxSerialNo, (await call('GET', `/cartons/${b.body.cartonNo}/label`)).body.boxSerialNo].sort();
      assert.deepEqual(serials, [1, 2]);
    });

    it('outer carton rules', async () => {
      assert.equal((await outerOk('ALREADY1')).error.code, 'ALREADY_SCANNED_CARTON');
      assert.equal((await outerOk('OTHERCONTRACT')).error.code, 'CONTRACT_MISMATCH');
      await pack('BOX-1', ['8901230041']);
      const again = await outerOk('BOX-1');
      assert.equal(again.ok, false);
      assert.equal(again.error.code, 'ALREADY_SCANNED_CARTON');
      assert.equal(again.error.severity, 'simple');
      assert.equal((await call('POST', '/scan/outer-carton', { barcode: 'X1', planningNo: 'nope' })).status, 404);
    });

    it('price tag rules, in order, with severities', async () => {
      const carton = (await outerOk('BOX-1')).carton;
      const ok = await tagScan(carton, '8901230051');
      assert.deepEqual(ok.tag, { barcode: '8901230051', item: 'W54087', size: '064', id: '20006' });
      assert.equal((await tagScan(carton, '8901230051', [ok.tag])).error.code, 'DUPLICATE_TAG');
      assert.equal((await tagScan(carton, '1234567')).error.code, 'WRONG_BARCODE');
      const over = await tagScan(carton, '8901230052', [ok.tag], 1);
      assert.equal(over.error.code, 'OVER_SCANNED');
      const size = await tagScan(carton, '8901230053X');
      assert.deepEqual(size.error, { code: 'SIZE_MISMATCH', severity: 'critical', message: 'Size mismatch' });
      const item = await tagScan(carton, '8901230054Y');
      assert.deepEqual(item.error, { code: 'ITEM_MISMATCH', severity: 'critical', message: 'Item mismatch' });
      // duplicate beats wrong size when both apply
      assert.equal((await tagScan(carton, '8901230053X', [{ barcode: '8901230053X' }])).error.code, 'DUPLICATE_TAG');
    });

    it('a tag already in a saved carton is a duplicate', async () => {
      await pack('BOX-1', ['8901230061']);
      const carton = (await outerOk('BOX-2')).carton;
      assert.equal((await tagScan(carton, '8901230061')).error.code, 'DUPLICATE_TAG');
    });

    it('every rejected scan counts as an error in the report', async () => {
      const carton = (await outerOk('BOX-1')).carton;
      await outerOk('ALREADY1');
      await tagScan(carton, '1234567');
      await tagScan(carton, '8901230071X');
      assert.equal((await call('GET', `/plannings/${PLAN}/report`)).body.errors, 3);
      assert.equal((await call('GET', '/plannings/202600002/report')).body.errors, 0);
    });

    it('save validation', async () => {
      const base = { requestId: 'v1', planningNo: PLAN, outerBarcode: 'BOX-9', cartonType: 'BDCM1', length: 60, width: 30, height: 40, pcsPlanned: 2 };
      const url = `/plannings/${PLAN}/cartons`;
      assert.equal((await call('POST', url, { ...base, tags: [] })).status, 400);
      assert.equal((await call('POST', url, { ...base, requestId: 'v2', tags: [{ barcode: '8901230081' }, { barcode: '8901230082' }, { barcode: '8901230083' }] })).status, 400);
      assert.equal((await call('POST', url, { ...base, requestId: 'v3', cartonType: 'NOPE', tags: [{ barcode: '8901230081' }] })).status, 400);
      assert.equal((await call('POST', url, { ...base, requestId: 'v4', planningNo: '202600002', tags: [{ barcode: '8901230081' }] })).status, 400);
      const wrongSize = await call('POST', url, { ...base, requestId: 'v5', tags: [{ barcode: '8901230081X' }] });
      assert.equal(wrongSize.status, 422);
      assert.match(wrongSize.body.message, /Size mismatch/);
      const dup = await call('POST', url, { ...base, requestId: 'v6', tags: [{ barcode: '8901230081' }, { barcode: '8901230081' }] });
      assert.equal(dup.status, 422);
      assert.equal((await call('POST', url, { ...base, requestId: 'v7', cartonType: 'OTHER', length: 0, tags: [{ barcode: '8901230081' }] })).status, 400);
      const other = await call('POST', url, { ...base, requestId: 'v8', cartonType: 'OTHER', length: 55, width: 44, height: 33, tags: [{ barcode: '8901230081' }] });
      assert.equal(other.status, 200);
      assert.equal(other.body.length, 55);
      assert.equal((await call('GET', `/plannings/${PLAN}`)).body.cartonsScanned, 1);
    });

    it('save is rejected when the outer carton or a tag is already saved', async () => {
      await pack('BOX-1', ['8901230091', '8901230092']);
      const url = `/plannings/${PLAN}/cartons`;
      const base = { planningNo: PLAN, cartonType: 'BDCM1', pcsPlanned: 1 };
      const sameOuter = await call('POST', url, { ...base, requestId: 'x1', outerBarcode: 'BOX-1', tags: [{ barcode: '8901230093' }] });
      assert.equal(sameOuter.status, 409);
      const sameTag = await call('POST', url, { ...base, requestId: 'x2', outerBarcode: 'BOX-2', tags: [{ barcode: '8901230091' }] });
      assert.equal(sameTag.status, 409);
      assert.equal((await call('GET', `/plannings/${PLAN}`)).body.cartonsScanned, 1);
      assert.equal((await call('GET', `/plannings/${PLAN}/cartons`)).body.length, 1);
    });

    it('supervisor approval, wrong passwords and lockout', async () => {
      assert.deepEqual((await call('POST', '/supervisors/verify', { supervisorId: 'S1', password: '1234' })).body, { ok: true });
      assert.deepEqual((await call('POST', '/supervisors/verify', { supervisorId: 'S1', password: 'nope' })).body, { ok: false });
      assert.deepEqual((await call('POST', '/supervisors/verify', { supervisorId: 'NOBODY', password: '1234' })).body, { ok: false });
      // 4 wrong passwords do not lock; the right password then works and resets the counter
      for (let i = 0; i < 4; i++) await call('POST', '/supervisors/verify', { supervisorId: 'S2', password: 'bad' + i });
      assert.deepEqual((await call('POST', '/supervisors/verify', { supervisorId: 'S2', password: '1234' })).body, { ok: true });
      // 5 wrong in a row lock the supervisor, even for the right password
      for (let i = 0; i < 5; i++) await call('POST', '/supervisors/verify', { supervisorId: 'S1', password: 'bad' + i });
      const r = (await call('POST', '/supervisors/verify', { supervisorId: 'S1', password: '1234' })).body;
      assert.equal(r.ok, false);
      assert.equal(r.locked, true);
      clock.t += 5 * 60 * 1000 + 1000;
      assert.deepEqual((await call('POST', '/supervisors/verify', { supervisorId: 'S1', password: '1234' })).body, { ok: true });
    });

    it('error responses are { message } with the right status', async () => {
      const bad = await call('POST', '/scan/outer-carton', undefined);
      assert.equal(bad.status, 400);
      assert.equal(typeof bad.body.message, 'string');
      const app = createApp(store, { demoData: true });
      const junk = await app({ method: 'POST', path: '/scan/price-tag', body: '{nope', user: 'x' });
      assert.equal(junk.status, 400);
      assert.equal((await call('GET', '/cartons/CTN-99999/label')).status, 404);
      assert.equal((await call('GET', '/nothing')).status, 404);
      assert.equal((await call('GET', '/plannings/zzz')).status, 404);
    });

    it('price tag scan needs a planning it can find', async () => {
      const r = await call('POST', '/scan/price-tag', { barcode: '8901230001', carton: { barcode: 'B', size: '064', id: '1' }, existing: [], pcsPlanned: 2 });
      assert.equal(r.status, 400);
      assert.match(r.body.message, /planningNo/);
    });
  });
}
