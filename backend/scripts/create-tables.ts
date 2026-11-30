// Creates the 10 tables (same layout as template.yaml). Used by the tests and for a local DynamoDB.
// Real AWS deployments get their tables from template.yaml, not from this script.
import { CreateTableCommand, DynamoDBClient, ListTablesCommand } from '@aws-sdk/client-dynamodb';
import { tablesFromEnv, type TableNames } from '../src/tables';

const S = 'S' as const;
const defs = (t: TableNames) => [
  { TableName: t.plannings, key: 'planningNo' },
  { TableName: t.cartons, key: 'cartonNo' },
  { TableName: t.cartonTags, key: 'barcode' },
  { TableName: t.outerCartons, key: 'barcode' },
  { TableName: t.priceTags, key: 'barcode' },
  { TableName: t.saveRequests, key: 'requestId' },
  { TableName: t.cartonTypes, key: 'code' },
  { TableName: t.supervisors, key: 'id' },
  { TableName: t.scanErrors, key: 'planningNo', sort: 'sk' },
  { TableName: t.counters, key: 'name' },
];

export async function createTables(client: DynamoDBClient, t: TableNames) {
  const existing = new Set((await client.send(new ListTablesCommand({}))).TableNames ?? []);
  for (const d of defs(t)) {
    if (existing.has(d.TableName)) continue;
    await client.send(new CreateTableCommand({
      TableName: d.TableName,
      BillingMode: 'PAY_PER_REQUEST',
      AttributeDefinitions: [{ AttributeName: d.key, AttributeType: S }, ...(d.sort ? [{ AttributeName: d.sort, AttributeType: S }] : [])],
      KeySchema: [{ AttributeName: d.key, KeyType: 'HASH' as const }, ...(d.sort ? [{ AttributeName: d.sort, KeyType: 'RANGE' as const }] : [])],
    }));
  }
}

if (process.argv[1]?.endsWith('create-tables.ts')) {
  const endpoint = process.env.DYNAMO_ENDPOINT;
  if (!endpoint) throw new Error('Set DYNAMO_ENDPOINT (e.g. http://localhost:8000). On AWS the tables come from template.yaml.');
  const client = new DynamoDBClient({ endpoint, region: 'ap-south-1', credentials: { accessKeyId: 'local', secretAccessKey: 'local' } });
  createTables(client, tablesFromEnv()).then(() => console.log('Tables ready'));
}
