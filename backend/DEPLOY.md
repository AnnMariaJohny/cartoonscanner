# Deploy to AWS: step by step (about 45 minutes the first time)

What you end up with: a website (Amplify) → API (API Gateway + Lambda) → DynamoDB, with login by Cognito. All in Mumbai (`ap-south-1`).

## 0. One-time setup
1. **AWS account** (free tier). Do NOT use the root user for daily work: create an IAM user (or IAM Identity Center user) with
   admin rights, make an access key for it. Turn on MFA for the root user.
2. **Budget alert**: AWS console → Billing → Budgets → create a small monthly budget with an email alert.
3. Install: [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html),
   [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html), Node.js 22.
4. `aws configure` → paste the access key, secret, region `ap-south-1`, output `json`. Check: `aws sts get-caller-identity`.

## 1. Backend
```bash
cd backend
npm ci
sam build
sam deploy --guided --stack-name carton-scanner --region ap-south-1 --capabilities CAPABILITY_IAM
```
Answer the questions: **SiteUrl** `*` (Enter), **DemoData** `true`, **AlertEmail** your email (confirm the email AWS sends),
then `y` to everything else. It takes a few minutes. When it ends it prints `ApiUrl`, `UserPoolId`, `UserPoolClientId`.

```bash
npm run seed -- --stack carton-scanner --demo
npm run create-user -- --stack carton-scanner --username ANMOL --password 'Pack@2026'
npm run frontend-env -- --stack carton-scanner
```
(`seed --demo` loads 2 plannings, the carton types and supervisors Kamal and Nimal, password `1234`.)

Quick API test (needs a token, so just test through the website in step 2).

## 2. Frontend on Amplify Hosting (no GitHub needed)
```bash
cd carton-scanner
git apply ../backend/frontend-changes/connect-to-backend.patch      # skip if you use the patched zip
# create the file .env.production with the 4 lines printed by `npm run frontend-env`
npm ci
npm run build
```
Zip the **contents** of the `dist` folder (so `index.html` is at the top of the zip, not inside a folder).
Then: AWS console → **Amplify** → *Create new app* → **Deploy without Git provider** → name `carton-scanner`, branch `main`
→ drag the zip → *Save and deploy*. You get `https://main.<id>.amplifyapp.com`.

**Fix page refreshes (important):** Amplify → your app → *Hosting* → *Rewrites and redirects* → *Manage redirects* → add:
- Source address: `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json)$)([^.]+$)/>`
- Target address: `/index.html`
- Type: `200 (Rewrite)`

(The `_redirects` file in the project is for Netlify and is ignored by Amplify.)
To update the site later, build again and upload a new zip (Amplify → *Deploy updates*).

## 3. Test everything
Open the Amplify URL → log in `ANMOL` / `Pack@2026` → pick planning 202600001 → Carton Scanning:
- Outer carton: type any code, e.g. `BOX-1001` (also try `ALREADY1` and `OTHERCONTRACT` for the errors)
- Price tags (set PCS Planned to 3): `8901230001`, `8901230002`, `8901230003`
  (`8901230004X` = size mismatch, `8901230005Y` = item mismatch, both need a supervisor: Kamal / `1234`; `1234567` = wrong barcode)
- Save carton → the label opens in a new tab → Report page.

If something fails: AWS console → CloudWatch → Log groups → the one for the `ApiFunction` (one JSON line per request with the status).

## 4. Tighten CORS (optional, after the site exists)
`sam deploy --guided` again and set **SiteUrl** to your Amplify URL.

## 5. Keep it alive
Everything here is pay-per-use and costs almost nothing at demo traffic, but check the Billing page after a day. Don't delete the
stack before the hackathon demo day. To remove everything later: delete the CloudFormation stack, the Amplify app, and the
DynamoDB tables (they are kept on purpose when a stack is deleted).
