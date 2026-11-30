# Carton Scanner (frontend)

React + TypeScript + Vite. Theme follows the Carton Scanner design mockup: cream background, white cards with thin borders, Fraunces serif headings, Archivo body text, black primary buttons, pastel status colours. Fonts are bundled (no internet needed).

## Run it

```bash
npm install
cp .env.example .env      # VITE_USE_MOCKS=true uses fake data
npm run dev               # http://localhost:5173
```

Restart `npm run dev` after editing `.env`.

## Demo for judges (no login)

Open **`/demo`** (e.g. `http://localhost:5173/demo` or `https://<your-amplify-site>/demo`), or click **Open demo** on the login page. It:
- skips login and loads fresh sample data (planning 202600001 with 2 cartons already packed)
- always uses the fake backend, even after the real backend is switched on, so judges can never touch real data
- shows a yellow tips bar with what to try, plus **Reset demo** and **Exit demo**
- shows test buttons on the scan screen, so no handheld scanner is needed

## Login rules

- Username: 3-30 letters, numbers, `.` `_` `-`
- Password: 8-64 characters, at least one uppercase, one lowercase, one number, no spaces (e.g. `Packing2026`)
- Rules live in `src/utils/password.ts`. Set the same password policy on the Cognito user pool.

## How to use

1. **Log in** (or open the demo).
2. **1 Plan:** click a planning, check its details, click **Start carton scanning**.
3. **Scan the outer carton.** Size, ID and Box No fill in.
4. Check **Carton type** and **PCS Planned** (pieces in this box).
5. **Scan each price tag.** Red bar = simple error, keep scanning. Locked = critical error, a supervisor picks their name and enters the password (`1234` on test data).
6. Fix mistakes with **Undo last tag** or **Remove piece** (then scan the tag to take it out).
7. **Save carton** when the count equals PCS Planned. The label opens in a new tab: **Print label**, then **Next carton**.
8. **5 Labels** to reprint, **6 Report** for totals, Print report, Download CSV, Finish planning.

## Who owns what

| File | Owner |
|---|---|
| `src/pages/Login.tsx`, `CreatePlanning.tsx`, `CompleteReport.tsx` | Dev 1 (done: login, planning list + details, report with print and CSV) |
| `src/pages/CartonScanning.tsx` (steps 2 to 4 on one screen), `state/ScanSession.tsx`, `hooks/useScanFeedback.ts`, `components/FlashOverlay.tsx` | Dev 2 (merged onto the v2 contract) |
| `src/pages/PrintLabel.tsx`, `src/pages/Labels.tsx`, `api/`, `types/`, `components/`, `layout/`, `state/`, `index.css` | Dev 3 |

## Rules for everyone

- Get ALL data from `import { api } from '../api'`. Never call `fetch` in a page.
- Import types with `import type { ... } from '../types'`.
- Colours are CSS variables in `src/index.css`. Ready classes:
  - Card: `<section class="panel"><h1 class="panel-title">…</h1><div class="panel-body">…</div></section>`, two cards side by side: wrap in `columns`
  - `subtitle` (grey line under a heading), `tiles` (grid for `<Tile>`)
  - Message bars: `bar bar-error` (e.g. "Wrong size: L scanned, carton is M"), `bar bar-ok`
  - Chips: `chip chip-ok` ("OK", "Scanner ready"), `chip chip-error` ("Rejected"), `chip chip-info` ("In progress")
  - Progress: `<div class="progress"><span style="width: 75%"></span></div>`
  - `table.grid` (scanned garments table), `list` (recent plannings list)
- Shared components: `Tile` (`variant="blue"` or `"green"`), `Button` (`primary` black, `secondary` outlined, `danger`), `Input` (forwards a ref, so a scanner field can be re-focused), `Modal`, `Toast`, `Spinner`, `Barcode`.
- Selected planning: `const { planning, setPlanning } = useWorkflow()`.

### Dev 1: login must store these

```ts
localStorage.setItem('token', r.token);
localStorage.setItem('user', r.name);
```

Any page inside the layout sends you to `/login` when there is no token.

### Scanner field (`ScannerInput`)

Use it for every scan box. It stays focused (also after button taps), submits on Enter or Tab, never drops a fast scan (the page queues them), strips scanner junk (control characters, spaces, `]C1` prefixes) and says whether it was a scanner or typed:

```tsx
<ScannerInput id="tag" label="Scan price tag" busy={pending > 0} disabled={!!locked}
  onScan={(code, source) => handleTag(code, source)} />
```

Chip states: Scanner ready / Checking... / Scanner locked / Click here to enable the scanner.

Open a label with `openLabel(cartonNo)` from `utils/barcode` (returns false if the browser blocked the pop-up). Labels can be reprinted from **5 Labels** or the Report. The header shows an **Online / Offline** badge.

## Carton Scanning screen (steps 2 to 4)

1. Scan the outer carton: Size, ID and Box Serial No tiles fill in.
2. Check carton type (Other = type L/W/H) and PCS Planned (remembered for the next carton).
3. Scan price tags. Simple errors: red bar, keep scanning. Critical errors: scanner locks until a supervisor approves (password `1234` on mocks); the tag goes to Wrong pick.
4. Remove piece (scan a tag to take it out), Undo last tag, or Cancel carton if needed.
5. Save carton when the count equals PCS Planned: the label opens in a new tab, the screen resets for the next carton.

Also: beep/buzz and a green/red flash on every scan (Sound feedback checkbox), fast scans are queued in order, a refresh mid-carton loses nothing, and Save is safe to press again after a network error. In dev mode there are test buttons for every error.

## Mock test barcodes

| Scan | Result |
|---|---|
| Any outer carton barcode | OK (size 064, ID 20006) |
| `ALREADY1` or a carton already saved | Already Scanned Carton (simple) |
| `OTHERCONTRACT` | Contract mismatch (simple) |
| Price tag not starting with `8901230` | Wrong Price Tag Barcode (simple) |
| Same tag twice | Duplicate Price Tag (simple) |
| More tags than PCS Planned | Over scanned (simple) |
| Tag ending in `X` | Size mismatch (critical) |
| Tag ending in `Y` | Item mismatch (critical) |
| Supervisor password | `1234` |

Mock data is saved in localStorage so the label tab can read it. Type `resetMock()` in the browser console to clear it.

## Printing

Print from Chrome or Edge, not from VS Code (VS Code's print window cannot print web pages). Open `/label/CTN-10001` (after saving a carton). Choose the label size, click Print label, set scale to 100 percent. Each size prints exactly one page. Add the real label stock size to `SIZES` in `PrintLabel.tsx`.

## Deploying (later)

The label opens on a deep link (`/label/...`), so the host must send every path to `index.html`. `public/_redirects` does this for Netlify-style hosts. On AWS Amplify add a rewrite: source `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json)$)([^.]+$)/>`, target `/index.html`, type `200 (Rewrite)`.

Backend developer: see `API.md` (full to-do list, rules and sample JSON).
