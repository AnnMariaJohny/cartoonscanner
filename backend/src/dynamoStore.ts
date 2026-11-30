import { DynamoDBClient, TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  BatchGetCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, ScanCommand,
  TransactWriteCommand, UpdateCommand, type TransactWriteCommandInput,
} from '@aws-sdk/lib-dynamodb';
import type { CartonType, Planning, Supervisor } from './types';
import type {
  ApprovalEntry, CartonRecord, CommitInput, CommitResult, OuterRecord,
  PriceTagRecord, ScanErrorEntry, SupervisorRecord,
} from './records';
import type { Store } from './store';
import { HttpError } from './app';
import type { TableNames } from './tables';

const SAVE_REQUEST_TTL_DAYS = 7;
const MAX_COMMIT_ATTEMPTS = 5;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rand = () => Math.random().toString(36).slice(2, 8);

export function makeDocClient(endpoint?: string) {
  const client = new DynamoDBClient(endpoint ? { endpoint, region: process.env.AWS_REGION ?? 'ap-south-1', credentials: { accessKeyId: 'local', secretAccessKey: 'local' } } : {});
  return DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
}

const toPlanning = (i: Record<string, any>): Planning => ({
  planningNo: i.planningNo, contract: i.contract, itemNo: i.itemNo, deliveryNo: i.deliveryNo ?? '',
  pcsPlanned: i.pcsPlanned ?? 0, cartonTypeName: i.cartonTypeName ?? '', boxesPlan: i.boxesPlan,
  plannedTime: i.plannedTime, cartonsTotal: i.cartonsTotal, cartonsScanned: i.cartonsScanned ?? 0,
});

export class DynamoStore implements Store {
  constructor(private db: DynamoDBDocumentClient, private t: TableNames) {}

  private async scanAll(params: ConstructorParameters<typeof ScanCommand>[0]) {
    const items: Record<string, any>[] = [];
    let key: Record<string, any> | undefined;
    do {
      const r = await this.db.send(new ScanCommand({ ...params, ExclusiveStartKey: key }));
      items.push(...(r.Items ?? []));
      key = r.LastEvaluatedKey;
    } while (key);
    return items;
  }

  private async get(table: string, key: Record<string, any>, consistent = true) {
    return (await this.db.send(new GetCommand({ TableName: table, Key: key, ConsistentRead: consistent }))).Item as Record<string, any> | undefined;
  }

  async listPlannings() {
    return (await this.scanAll({ TableName: this.t.plannings })).map(toPlanning).sort((a, b) => a.planningNo.localeCompare(b.planningNo));
  }
  async getPlanning(no: string) {
    const i = await this.get(this.t.plannings, { planningNo: no });
    return i ? toPlanning(i) : null;
  }
  async findPlanningsByContract(contract: string) {
    return (await this.scanAll({ TableName: this.t.plannings, FilterExpression: 'contract = :c', ExpressionAttributeValues: { ':c': contract } })).map(toPlanning);
  }
  async listCartonTypes() {
    const items = (await this.scanAll({ TableName: this.t.cartonTypes })) as CartonType[];
    const rows = items.map((i) => ({ code: i.code, label: i.label, length: i.length, width: i.width, height: i.height }));
    return rows.sort((a, b) => (a.code === 'OTHER' ? 1 : b.code === 'OTHER' ? -1 : a.code.localeCompare(b.code)));
  }
  async listSupervisors(): Promise<Supervisor[]> {
    const items = await this.scanAll({ TableName: this.t.supervisors, ProjectionExpression: 'id, #n', ExpressionAttributeNames: { '#n': 'name' } });
    return items.map((i) => ({ id: i.id, name: i.name })).sort((a, b) => a.id.localeCompare(b.id));
  }
  async getSupervisor(id: string) {
    const i = await this.get(this.t.supervisors, { id });
    return i ? ({ id: i.id, name: i.name, passwordHash: i.passwordHash, failedAttempts: i.failedAttempts ?? 0, lockedUntil: i.lockedUntil ?? 0 } as SupervisorRecord) : null;
  }
  async setSupervisorState(id: string, failedAttempts: number, lockedUntil: number) {
    await this.db.send(new UpdateCommand({
      TableName: this.t.supervisors, Key: { id }, ConditionExpression: 'attribute_exists(id)',
      UpdateExpression: 'SET failedAttempts = :f, lockedUntil = :l', ExpressionAttributeValues: { ':f': failedAttempts, ':l': lockedUntil },
    }));
  }
  async getOuter(barcode: string) {
    return ((await this.get(this.t.outerCartons, { barcode })) as OuterRecord | undefined) ?? null;
  }
  async getCartonByOuter(barcode: string) {
    const no = (await this.getOuter(barcode))?.savedCartonNo;
    return no ? this.getCarton(no) : null;
  }
  async getCarton(cartonNo: string) {
    return ((await this.get(this.t.cartons, { cartonNo })) as CartonRecord | undefined) ?? null;
  }
  async listCartons(planningNo: string) {
    // Read the carton numbers from the planning (strongly consistent), then fetch them,
    // so a carton saved a moment ago is always in the list.
    const p = await this.get(this.t.plannings, { planningNo });
    const nos: string[] = p?.cartonNos ?? [];
    const out: CartonRecord[] = [];
    for (let i = 0; i < nos.length; i += 100) {
      const keys = nos.slice(i, i + 100).map((cartonNo) => ({ cartonNo }));
      let pending: Record<string, any>[] | undefined = keys;
      while (pending && pending.length) {
        const r: any = await this.db.send(new BatchGetCommand({ RequestItems: { [this.t.cartons]: { Keys: pending, ConsistentRead: true } } }));
        out.push(...((r.Responses?.[this.t.cartons] ?? []) as CartonRecord[]));
        pending = r.UnprocessedKeys?.[this.t.cartons]?.Keys;
      }
    }
    return out.sort((a, b) => a.boxSerialNo - b.boxSerialNo);
  }
  async getPriceTag(barcode: string) {
    const i = await this.get(this.t.priceTags, { barcode });
    return i ? ({ barcode: i.barcode, item: i.item, size: i.size, id: i.id } as PriceTagRecord) : null;
  }
  async getTagOwner(barcode: string) {
    return ((await this.get(this.t.cartonTags, { barcode }))?.cartonNo as string | undefined) ?? null;
  }
  async getSaveRequest(requestId: string) {
    const no = (await this.get(this.t.saveRequests, { requestId }))?.cartonNo as string | undefined;
    return no ? this.getCarton(no) : null;
  }
  async logScanError(planningNo: string, e: ScanErrorEntry) {
    await this.db.send(new PutCommand({ TableName: this.t.scanErrors, Item: { planningNo, sk: `e#${new Date().toISOString()}#${rand()}`, ...e } }));
  }
  async logApproval(planningNo: string, a: ApprovalEntry) {
    await this.db.send(new PutCommand({ TableName: this.t.scanErrors, Item: { planningNo, sk: `a#${new Date().toISOString()}#${rand()}`, ...a } }));
  }
  async countErrors(planningNo: string) {
    let n = 0;
    let key: Record<string, any> | undefined;
    do {
      const r = await this.db.send(new QueryCommand({
        TableName: this.t.scanErrors, KeyConditionExpression: 'planningNo = :p AND begins_with(sk, :e)',
        ExpressionAttributeValues: { ':p': planningNo, ':e': 'e#' }, Select: 'COUNT', ExclusiveStartKey: key, ConsistentRead: true,
      }));
      n += r.Count ?? 0;
      key = r.LastEvaluatedKey;
    } while (key);
    return n;
  }

  private async nextCartonNo() {
    const r = await this.db.send(new UpdateCommand({
      TableName: this.t.counters, Key: { name: 'cartonNo' }, UpdateExpression: 'ADD #v :one',
      ExpressionAttributeNames: { '#v': 'value' }, ExpressionAttributeValues: { ':one': 1 }, ReturnValues: 'UPDATED_NEW',
    }));
    return 'CTN-' + (10000 + (r.Attributes!.value as number));
  }

  async commitCarton({ carton, tags }: CommitInput): Promise<CommitResult> {
    for (let attempt = 0; attempt < MAX_COMMIT_ATTEMPTS; attempt++) {
      const planning = await this.get(this.t.plannings, { planningNo: carton.planningNo });
      if (!planning) return { kind: 'conflict', message: 'Planning not found' };
      const prev: number = planning.cartonsScanned ?? 0;
      const cartonNo = await this.nextCartonNo();
      const record: CartonRecord = { ...carton, cartonNo, boxSerialNo: prev + 1 };

      // Order matters: the failure handling below uses these positions.
      const items: NonNullable<TransactWriteCommandInput['TransactItems']> = [
        /* 0 */ { Put: { TableName: this.t.saveRequests, Item: { requestId: carton.requestId, cartonNo, expiresAt: Math.floor(Date.now() / 1000) + SAVE_REQUEST_TTL_DAYS * 86400 }, ConditionExpression: 'attribute_not_exists(requestId)' } },
        /* 1 */ { Put: { TableName: this.t.cartons, Item: record, ConditionExpression: 'attribute_not_exists(cartonNo)' } },
        /* 2 */ { Update: { TableName: this.t.outerCartons, Key: { barcode: carton.outerBarcode }, UpdateExpression: 'SET savedCartonNo = :c', ConditionExpression: 'attribute_not_exists(savedCartonNo)', ExpressionAttributeValues: { ':c': cartonNo } } },
        ...tags.map((t) => ({ Put: { TableName: this.t.cartonTags, Item: { barcode: t.barcode, cartonNo, item: t.item, size: t.size, id: t.id }, ConditionExpression: 'attribute_not_exists(barcode)' } })),
        /* last */ { Update: { TableName: this.t.plannings, Key: { planningNo: carton.planningNo }, UpdateExpression: 'SET cartonsScanned = :next, cartonNos = list_append(if_not_exists(cartonNos, :empty), :one)', ConditionExpression: 'attribute_exists(planningNo) AND (attribute_not_exists(cartonsScanned) OR cartonsScanned = :prev)', ExpressionAttributeValues: { ':next': prev + 1, ':prev': prev, ':empty': [], ':one': [cartonNo] } } },
      ];

      try {
        await this.db.send(new TransactWriteCommand({ TransactItems: items }));
        return { kind: 'saved', carton: record };
      } catch (e) {
        if (!(e instanceof TransactionCanceledException)) throw e;
        const codes = (e.CancellationReasons ?? []).map((r) => r.Code ?? 'None');
        const failed = (i: number) => codes[i] === 'ConditionalCheckFailed';
        if (failed(0)) {
          const repeat = await this.getSaveRequest(carton.requestId);
          if (repeat) return { kind: 'repeat', carton: repeat };
        }
        if (failed(2)) return { kind: 'conflict', message: 'This outer carton is already saved' };
        const tagIdx = tags.findIndex((_, i) => failed(3 + i));
        if (tagIdx >= 0) return { kind: 'conflict', message: `Price tag ${tags[tagIdx].barcode} is already in another saved carton` };
        // planning counter moved (another carton saved at the same time), or a transient conflict: try again
        await sleep(30 * (attempt + 1) + Math.random() * 40);
      }
    }
    throw new HttpError(503, 'Server is busy. Press Save again.');
  }
}
