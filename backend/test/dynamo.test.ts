// Runs the same tests against a DynamoDB-compatible endpoint (DynamoDB Local, moto, ...).
//   DYNAMO_ENDPOINT=http://localhost:8000 npm test
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { defineSuite } from './suite';
import { DynamoStore, makeDocClient } from '../src/dynamoStore';
import { createTables } from '../scripts/create-tables';
import { seedDynamo } from '../src/seedDynamo';
import type { TableNames } from '../src/tables';

const endpoint = process.env.DYNAMO_ENDPOINT;
let run = 0;

if (endpoint) {
  defineSuite('DynamoStore', async () => {
    const p = `t${Date.now().toString(36)}${++run}-`; // fresh tables per test
    const names: TableNames = {
      plannings: p + 'Plannings', cartons: p + 'Cartons', cartonTags: p + 'CartonTags', outerCartons: p + 'OuterCartons',
      priceTags: p + 'PriceTags', saveRequests: p + 'SaveRequests', cartonTypes: p + 'CartonTypes',
      supervisors: p + 'Supervisors', scanErrors: p + 'ScanErrors', counters: p + 'Counters',
    };
    const raw = new DynamoDBClient({ endpoint, region: 'ap-south-1', credentials: { accessKeyId: 'local', secretAccessKey: 'local' } });
    await createTables(raw, names);
    const db = makeDocClient(endpoint);
    await seedDynamo(db, names, '1234');
    return { store: new DynamoStore(db, names), clock: { t: Date.now() } };
  });
}
