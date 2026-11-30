// Loads data into the deployed tables. Add  --stack carton-scanner  (your stack name) to find the tables automatically.
//   npm run seed -- --stack carton-scanner --demo     sample plannings, carton types, supervisors (password 1234)
//   SEED_SUPERVISOR_PASSWORD=... npm run seed -- --stack carton-scanner     same, with your own supervisor password
//   npm run seed -- --outer outer.csv           CSV: barcode,contract,size,id
//   npm run seed -- --tags tags.csv             CSV: barcode,item,size,id
// Without --stack, table names are read from the environment (see backend/README.md).
import { readFileSync } from 'node:fs';
import { makeDocClient } from '../src/dynamoStore';
import { applyTableEnv, arg, stackOutputs } from './stack';
import { batchPut, seedDynamo } from '../src/seedDynamo';
import { tablesFromEnv } from '../src/tables';

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const value = (n: string) => args[args.indexOf(n) + 1];

function readCsv(path: string, cols: string[]) {
  return readFileSync(path, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    .filter((l, i) => !(i === 0 && l.toLowerCase().startsWith(cols[0])))
    .map((l) => { const v = l.split(',').map((x) => x.trim()); return Object.fromEntries(cols.map((c, i) => [c, v[i]])); });
}

async function main() {
  const stack = arg('--stack');
  if (stack) applyTableEnv(stackOutputs(stack, arg('--region')));
  if (arg('--region')) process.env.AWS_REGION = arg('--region');
  const t = tablesFromEnv();
  const db = makeDocClient(process.env.DYNAMO_ENDPOINT);
  if (flag('--outer')) {
    const rows = readCsv(value('--outer'), ['barcode', 'contract', 'size', 'id']);
    await batchPut(db, t.outerCartons, rows);
    console.log(`Loaded ${rows.length} outer cartons`);
  }
  if (flag('--tags')) {
    const rows = readCsv(value('--tags'), ['barcode', 'item', 'size', 'id']);
    await batchPut(db, t.priceTags, rows);
    console.log(`Loaded ${rows.length} price tags`);
  }
  if (flag('--demo') || process.env.SEED_SUPERVISOR_PASSWORD) {
    await seedDynamo(db, t, process.env.SEED_SUPERVISOR_PASSWORD ?? '1234');
    console.log('Loaded plannings, carton types and supervisors');
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
