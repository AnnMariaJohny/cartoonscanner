# Carton Scanner: backend handover

The frontend is finished and runs on mock data. This file is everything the backend needs to build.
- Exact JSON shapes: `src/types/index.ts`
- Working reference behaviour: `src/api/mock.ts` (every rule below is implemented there)
- Where the frontend calls you: `src/api/index.ts` (only this file changes when you go live)

To see the app: `npm install`, `cp .env.example .env`, `npm run dev`, log in with anything. On the Carton Scanning screen there are dev test buttons for every error.

---

## 1. Backend to-do checklist

- [ ] API Gateway + Lambda (or any REST API) with the 12 endpoints in section 3
- [ ] DynamoDB (or SQL) tables for plannings, cartons, price tags, supervisors, scan errors (section 6)
- [ ] Login: Cognito user pool (Dev 1 connects the login page). API Gateway checks `Authorization: Bearer <token>` with a Cognito authorizer
- [ ] Cognito password policy = the app's rules: min 8 (max 64) characters, uppercase, lowercase, number, no spaces. Usernames: 3-30 of `A-Z a-z 0-9 . _ -`. The server must enforce these too, not only the app
- [ ] Nothing needed for the judges' demo (`/demo`): it always runs on the built-in fake data and never calls the API
- [ ] Return `401` for a missing/expired token; return `{ "message": "..." }` with every 4xx/5xx (the app shows that text)
- [ ] CORS: allow the Amplify site address and `http://localhost:5173`, headers `Content-Type, Authorization`, methods `GET, POST, OPTIONS`
- [ ] Scan rules in section 4, checked in that order, on the server (the server is the authority)
- [ ] Save carton is **idempotent** on `requestId` (section 5)
- [ ] Count scan errors per planning for the report
- [ ] Region: `ap-southeast-1` (Singapore) is closest to Malaysia
- [ ] Send the frontend team the API base URL. They set `VITE_USE_MOCKS=false` and `VITE_API_URL=<url>`

---

## 2. Conventions

- JSON in and out, `Content-Type: application/json`
- Times are ISO 8601 strings, e.g. `2026-11-27T07:14:48.370Z`
- Sizes are code strings, e.g. `"064"` (not numbers, keep the leading zero)
- Path values are URL-encoded by the frontend (e.g. `/cartons/CTN-10001/label`)
- **Scan rule failures are NOT HTTP errors.** `/scan/*` returns `200` with `{ "ok": false, "error": {...} }`. Use 4xx/5xx only for real failures (bad request, not found, server error)

---

## 3. Endpoints

| # | Purpose | Method and path | Request body | Response |
|---|---|---|---|---|
| 1 | Login | `POST /auth/login` | `{ username, password }` | `{ token, name }` (replaced by Cognito later) |
| 2 | List plannings | `GET /plannings` | - | `Planning[]` |
| 3 | Planning details | `GET /plannings/{planningNo}` | - | `Planning` (404 if missing) |
| 4 | Carton types | `GET /carton-types` | - | `CartonType[]` (include one `OTHER` with 0 dimensions) |
| 5 | Supervisors | `GET /supervisors` | - | `Supervisor[]` (no passwords!) |
| 6 | Scan outer carton | `POST /scan/outer-carton` | `{ barcode, planningNo }` | `OuterScanResult` |
| 7 | Scan price tag | `POST /scan/price-tag` | `{ barcode, carton, existing, pcsPlanned }` | `TagScanResult` |
| 8 | Verify supervisor | `POST /supervisors/verify` | `{ supervisorId, password }` | `{ ok: boolean }` |
| 9 | Save carton | `POST /plannings/{planningNo}/cartons` | `SaveCartonInput` | `ScannedCarton` |
| 10 | Saved cartons | `GET /plannings/{planningNo}/cartons` | - | `ScannedCarton[]` (oldest first) |
| 11 | Label data | `GET /cartons/{cartonNo}/label` | - | `CartonLabel` (404 if missing) |
| 12 | Report | `GET /plannings/{planningNo}/report` | - | `Report` |

Not needed (from the old v1 plan, replaced by 6 and 7): `GET /cartons/{barcode}`, `GET /garments/{barcode}`.

### Shapes

```ts
Planning      { planningNo, contract, itemNo, boxesPlan, plannedTime, cartonsTotal, cartonsScanned }
CartonType    { code, label, length, width, height }
Supervisor    { id, name }
OuterCarton   { barcode, size, id, boxSerialNo }
PriceTag      { barcode, item, size, id }
ScanError     { code, severity: 'simple' | 'critical', message }
OuterScanResult { ok, carton?: OuterCarton, error?: ScanError }
TagScanResult   { ok, tag?: PriceTag, error?: ScanError }
SaveCartonInput { requestId, planningNo, outerBarcode, cartonType, length, width, height, pcsPlanned, tags: PriceTag[] }
ScannedCarton { cartonNo, optionSize, cartonType, length, width, height, packQty, packTime }
CartonLabel   { cartonNo, barcode, contract, itemNo, size, id, packQty, packTime, boxSerialNo }
Report        { planningNo, planned, scanned, cartonsSaved, errors }
```

---

## 4. Scan rules (in this order)

**Outer carton** (`POST /scan/outer-carton`):

| Check | Code | Severity | Message |
|---|---|---|---|
| Barcode already belongs to a saved carton | `ALREADY_SCANNED_CARTON` | simple | Already Scanned Carton |
| Carton belongs to a different contract than the planning | `CONTRACT_MISMATCH` | simple | Contract mismatch |
| Otherwise OK: look up and return `size` and `id` for this carton, and `boxSerialNo` = saved cartons in this planning + 1 | | | |

**Price tag** (`POST /scan/price-tag`). `existing` = tags already accepted in this carton (not saved yet):

| Check | Code | Severity | Message |
|---|---|---|---|
| Barcode is already in `existing` | `DUPLICATE_TAG` | simple | Duplicate Price Tag |
| Barcode format/length is wrong (mock: must start with `8901230`) | `WRONG_BARCODE` | simple | Length Mismatch, Wrong Price Tag Barcode Scanned |
| `existing.length >= pcsPlanned` | `OVER_SCANNED` | simple | PCS count inside the Box will exceed the limit |
| Tag size differs from `carton.size` | `SIZE_MISMATCH` | **critical** | Size mismatch |
| Tag item differs from the planning's `itemNo` | `ITEM_MISMATCH` | **critical** | Item mismatch |
| Otherwise OK: return the tag `{ barcode, item, size, id }` | | | |

- **Simple:** the app shows a red bar and scanning continues.
- **Critical:** the app locks scanning until a supervisor picks their name and their password passes `POST /supervisors/verify`. The wrong tag is listed under "Wrong pick" and is not counted.
- Remove piece / undo happen only in the frontend, because the carton is not saved yet.
- Count every `ok: false` result (both endpoints) against the planning: that number is `Report.errors`.
- Mock test codes: outer `ALREADY1`, `OTHERCONTRACT`; tags ending `X` = size mismatch, `Y` = item mismatch; supervisor password `1234`.

---

## 5. Save carton rules (`POST /plannings/{planningNo}/cartons`)

1. **Idempotent:** if a carton was already saved with this `requestId`, return that same `ScannedCarton` with `200` and save nothing. (The app reuses `requestId` when the operator presses Save again after a network error.)
2. Reject (`409`, `{ message }`) if `outerBarcode` is already saved, or if any tag barcode is already in another saved carton.
3. Reject (`400`) if `tags` is empty or `tags.length > pcsPlanned`. (The app only enables Save when `tags.length === pcsPlanned`.)
4. Re-check every tag with the section 4 rules. Do not trust the client.
5. Assign `cartonNo` (e.g. `CTN-10001`), `boxSerialNo` (1, 2, 3... within the planning), `packQty = tags.length`, `packTime = now`, `optionSize` = the outer carton's size.
6. Increase the planning's `cartonsScanned` by 1.

Sample request:
```json
{
  "requestId": "mih3k2x1-a8f02kq9",
  "planningNo": "202600001",
  "outerBarcode": "BOX-1",
  "cartonType": "BDCM1",
  "length": 60, "width": 30, "height": 40,
  "pcsPlanned": 3,
  "tags": [
    { "barcode": "8901230011", "item": "W54087", "size": "064", "id": "20006" },
    { "barcode": "8901230012", "item": "W54087", "size": "064", "id": "20006" },
    { "barcode": "8901230013", "item": "W54087", "size": "064", "id": "20006" }
  ]
}
```
Sample response:
```json
{ "cartonNo": "CTN-10001", "optionSize": "064", "cartonType": "BDCM1", "length": 60, "width": 30,
  "height": 40, "packQty": 3, "packTime": "2026-11-27T09:40:12.120Z" }
```

`GET /cartons/CTN-10001/label`:
```json
{ "cartonNo": "CTN-10001", "barcode": "BOX-1", "contract": "MG8463351-01", "itemNo": "W54087",
  "size": "064", "id": "20006", "packQty": 3, "packTime": "2026-11-27T09:40:12.120Z", "boxSerialNo": 1 }
```

`GET /plannings/202600001/report`:
```json
{ "planningNo": "202600001", "planned": 20, "cartonsSaved": 1, "scanned": 3, "errors": 7 }
```
`planned` = boxesPlan, `scanned` = total pieces in saved cartons, `errors` = rejected scans.

Sample critical error from `POST /scan/price-tag`:
```json
{ "ok": false, "error": { "code": "SIZE_MISMATCH", "severity": "critical", "message": "Size mismatch" } }
```

---

## 6. Suggested tables (DynamoDB)

| Table | Key | Fields |
|---|---|---|
| Plannings | `planningNo` | contract, itemNo, boxesPlan, plannedTime, cartonsTotal, cartonsScanned |
| Cartons | `cartonNo` (GSI on `planningNo`, GSI on `outerBarcode`) | requestId, outerBarcode, size, id, boxSerialNo, cartonType, L/W/H, packQty, packTime |
| CartonTags | `barcode` (GSI on `cartonNo`) | cartonNo, item, size, id |
| OuterCartons (lookup) | `barcode` | contract, size, id |
| Supervisors | `id` | name, passwordHash (never return it) |
| ScanErrors | `planningNo` + timestamp | barcode, code, severity, operator |

Use a DynamoDB transaction for Save (carton + tags + planning counter) so a half-saved carton is impossible.

---

## 7. Questions for the backend person

- Where do the Size and ID for an outer carton come from? (Assumed: a lookup table, not decoded from the barcode.)
- How are plannings created? There is no `POST /plannings` yet. If plannings come from another system, fine. If not, add `POST /plannings` and the frontend will add a form.
- Should a planning be closed? If yes, add `POST /plannings/{planningNo}/complete`. "Finish planning" in the app is ready to call it.
- Should supervisor approvals be recorded (who approved which wrong tag)? If yes, accept optional `{ barcode, reason }` in `POST /supervisors/verify`.
- Real price tag barcode format (length, prefix) for the `WRONG_BARCODE` check.
