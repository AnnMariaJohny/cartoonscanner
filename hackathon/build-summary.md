# Build Summary: AWS services used and why

| Service | What it does here | Why this one |
|---|---|---|
| **AWS Amplify Hosting** | Serves the React web app | Simple static hosting with a free HTTPS URL; deploy by uploading the build |
| **Amazon Cognito** | Operator login; issues a token the API checks | Managed users and passwords; admin-created accounts only; no password code of our own |
| **Amazon API Gateway (HTTP API)** | Public REST API, checks the Cognito token on every route, CORS, throttling | Cheap, built-in token check, blocks floods |
| **AWS Lambda (Node.js 22, ARM)** | All business rules: scan checks, save carton, supervisor check, report | Pay per request, no servers; scales to zero on idle (fits the free tier) |
| **Amazon DynamoDB** | 10 tables: plannings, cartons, price tags, outer cartons, supervisors, scan errors, counters... | No servers, on-demand billing, single-digit-ms reads. **Transactions** make "save carton" all-or-nothing, and conditional writes make a tag or outer carton impossible to save twice |
| **Amazon CloudWatch + SNS** | Logs (JSON line per request), alarms on errors, email alerts | See problems without extra tools |
| **AWS IAM** | The Lambda can only touch its own 10 tables | Least privilege |
| **AWS SAM / CloudFormation** | The whole backend is one template (`backend/template.yaml`) | Repeatable deploy, one command |

## Key design decisions
- **The server is the authority.** The browser only shows results; every rule is checked again on save.
- **Idempotent save.** The app sends a `requestId`; pressing Save twice after a network error never saves two cartons.
- **Supervisor control** for critical errors, with bcrypt-hashed passwords, 5-minute lockout after 5 wrong tries, and an audit record.
- **Tests:** 13 behaviour tests run against both an in-memory store and the DynamoDB code.
- Development process: [FILL IN: who built what, timeline, what you learned].
