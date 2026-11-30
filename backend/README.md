# Carton Scanner: backend

Node.js 22 + TypeScript on AWS: API Gateway (HTTP API) → one Lambda → DynamoDB, sign-in with Cognito.
Implements every endpoint, rule and shape in `BackendSetup.md` (sections 3 to 5) for the frontend in `carton-scanner/`.

```
src/app.ts          all business rules + routing (no AWS code, so it is easy to test)
src/store.ts        what the rules need from storage (interface)
src/dynamoStore.ts  DynamoDB version (Lambda)      src/memoryStore.ts  in-memory version (local server, tests)
src/index.ts        Lambda entry point             src/local.ts        local dev server
src/types.ts        the API contract, copied from the frontend (src/types/index.ts). Re-copy if it changes.
template.yaml       AWS SAM template: Cognito, API, Lambda, 10 DynamoDB tables, alarms
scripts/            seed-dynamo.ts, create-user.ts, frontend-env.ts (all take --stack <name>); create-tables.ts (local DynamoDB only)
test/               13 behaviour tests, run against both stores
frontend-changes/   patch for the frontend (see step 3)         DEPLOY.md  step-by-step AWS deployment
```

## 1. Try it on your laptop (no AWS needed)

```bash
cd backend && npm install
npm run local                      # API on http://localhost:3001, in-memory data, supervisor password 1234
```
In the frontend `.env`: `VITE_USE_MOCKS=false` and `VITE_API_URL=http://localhost:3001`, then restart `npm run dev`.
Any username/password logs in (local-only `/auth/login`). Data resets when you stop the server, which is also how you
"reset" tags already used (a price tag can only be in one saved carton, like production).

Tests: `npm test` (memory store). To also test the DynamoDB code, point `DYNAMO_ENDPOINT` at DynamoDB Local or moto
(`DYNAMO_ENDPOINT=http://localhost:8000 npm test`).

## 2. Put it on AWS (region ap-south-1): full steps are in `DEPLOY.md`

Short version, from the `backend/` folder (after `aws configure` and installing the AWS CLI and SAM CLI):
```bash
npm ci
sam build
sam deploy --guided --stack-name carton-scanner --region ap-south-1 --capabilities CAPABILITY_IAM   # press Enter for defaults
npm run seed -- --stack carton-scanner --demo                                 # plannings, carton types, supervisors
npm run create-user -- --stack carton-scanner --username ANMOL --password 'Pack@2026'   # a login for the app
npm run frontend-env -- --stack carton-scanner                                # prints the frontend .env.production lines
```

## 3. Connect the frontend

`cd carton-scanner && git apply ../backend/frontend-changes/connect-to-backend.patch` (or use the already patched copy
`carton-scanner-frontend-patched.zip`). The patch does three things:
1. **Cognito sign-in** in `src/api/index.ts` (a plain request, no new library). Used when `VITE_COGNITO_REGION` and
   `VITE_USER_POOL_CLIENT_ID` are set; otherwise the app calls `/auth/login` (local server only).
2. Sends `planningNo` with every price-tag scan (the server needs it for the item check and the error count).
3. Sends who-approved-what with the supervisor password check (audit trail) and shows the lockout message.

Then build with the printed env lines in `.env.production` and host the `dist` folder on Amplify (see `DEPLOY.md`).

## 4. Going to production (turn off demo data)

`DemoData=true` accepts any outer-carton barcode (size `064`, id `20006`) and any price tag starting `8901230`
(tags ending `X` / `Y` give the critical errors). That is for demos and first tests only.
For real use, set `DemoData=false` (re-run `sam deploy --guided`, answer `false`) and load your real data:
```bash
npm run seed -- --stack carton-scanner --outer outer.csv     # barcode,contract,size,id     (every outer carton)
npm run seed -- --stack carton-scanner --tags tags.csv       # barcode,item,size,id         (every price tag)
```
Then an outer carton or tag that is not in those tables is rejected. **Open question for the business:** where do
these lists come from, and how is a real price-tag barcode decoded? If the size/item are encoded in the barcode, change
`resolveTag()` in `src/app.ts` (about 10 lines).

## What I decided where BackendSetup.md was open or different

- **No secondary indexes.** The list of saved cartons is read through the planning (strongly consistent), so the carton
  you just saved is always in the list. "Outer carton already saved" is an atomic marker on the `OuterCartons` row.
- **Scan errors table:** sort keys start with `e#` (rejected scan, counted in the report) or `a#` (supervisor approval).
- **A tag already in a saved carton is a duplicate at scan time** (`DUPLICATE_TAG`), not only a 409 at save.
- **Unknown outer-carton barcode:** `ok:false`, code `WRONG_BARCODE`, message "Carton barcode not found".
- **`planningNo` in the price-tag body** (optional, but send it): the server needs it for the item check and error count.
  Without it the server tries to find the planning from the carton's contract.
- **Supervisor verify** also accepts `barcode`, `planningNo`, `code` to record who approved which wrong tag. After 5 wrong
  passwords the supervisor is locked 5 minutes (answer `{ ok:false, locked:true, message }`).
- **Save re-checks everything** (duplicates, saved elsewhere, tag size/item against the planning and outer carton, carton
  type and size). Rule failures answer 422, conflicts 409, bad input 400. Max 95 tags per carton (DynamoDB transaction limit).
- **Tokens last 12 hours** (the app has no token refresh, so one login covers a shift). `BackendSetup.md` said 1 hour.
- **Planning fields:** `deliveryNo`, `pcsPlanned`, `cartonTypeName` (added in the latest frontend) are stored on the planning and returned as is.
- **Not built (open questions in BackendSetup.md section 7):** `POST /plannings` (create), `POST /plannings/{no}/complete`.

## Tested / not tested

Passing: 13 behaviour tests on the memory store and on the DynamoDB store (against the moto emulator, including two
cartons saved at the same time); `tsc`; the Lambda bundle builds and answers; `cfn-lint` on `template.yaml` (with the SAM transform).
**Not done: a real deployment to AWS.** First deploy may need small fixes (account limits, a parameter value); tell me the error.
