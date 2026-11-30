import { BatchWriteCommand, PutCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import bcrypt from 'bcryptjs';
import { SEED_CARTON_TYPES, SEED_PLANNINGS, SEED_SUPERVISORS } from './seedData';
import type { TableNames } from './tables';

export async function batchPut(db: DynamoDBDocumentClient, table: string, items: Record<string, unknown>[]) {
  for (let i = 0; i < items.length; i += 25) {
    let req: Record<string, unknown>[] = items.slice(i, i + 25);
    for (let tries = 0; req.length && tries < 6; tries++) {
      const r = await db.send(new BatchWriteCommand({ RequestItems: { [table]: req.map((Item) => ({ PutRequest: { Item } })) } }));
      req = (r.UnprocessedItems?.[table] ?? []).map((w) => w.PutRequest!.Item!);
      if (req.length) await new Promise((res) => setTimeout(res, 100 * (tries + 1)));
    }
    if (req.length) throw new Error('DynamoDB kept rejecting writes. Try again.');
  }
}

/** Sample plannings, carton types and supervisors. Supervisor passwords are stored as bcrypt hashes. */
export async function seedDynamo(db: DynamoDBDocumentClient, t: TableNames, supervisorPassword: string) {
  await batchPut(db, t.plannings, SEED_PLANNINGS.map((p) => ({ ...p, cartonNos: [] })));
  await batchPut(db, t.cartonTypes, SEED_CARTON_TYPES as unknown as Record<string, unknown>[]);
  const passwordHash = bcrypt.hashSync(supervisorPassword, 10);
  for (const s of SEED_SUPERVISORS) {
    await db.send(new PutCommand({ TableName: t.supervisors, Item: { ...s, passwordHash, failedAttempts: 0, lockedUntil: 0 } }));
  }
}
