# Carton Scanner

Unified frontend + AWS serverless backend repository for Carton Scanner.

## Project Structure

- `frontend/` — React + TypeScript + Vite web app (patched for Cognito + backend audit trail)
- `backend/` — Node.js 22 + TypeScript AWS SAM backend (API Gateway HTTP API, Lambda, DynamoDB, Cognito)
- `hackathon/` — Hackathon brief, demo script, and submission checklist
- `scripts/dev.mjs` — Runs both local backend (`http://localhost:3001`) and frontend (`http://localhost:5173`)
- `scripts/deploy-aws.mjs` — End-to-end AWS deployment script (SAM build/deploy, DynamoDB seed, Cognito user, `frontend/.env.production`, and `frontend-dist.zip`)

## Local Development

`frontend/.env` is pre-configured with `VITE_USE_MOCKS=false` and `VITE_API_URL=http://localhost:3001`.

```bash
npm run install:all
npm run dev
```

- Frontend: `http://localhost:5173` (any username/password logs in locally; supervisor password: `1234`)
- Judge demo (in-browser mocks): `http://localhost:5173/demo`
- Backend API: `http://localhost:3001`

## Checks & Tests

```bash
npm test      # Run backend test suite
npm run check # Typecheck backend, lint and build frontend
```

## Deploy to AWS

Prerequisites:
1. Install AWS CLI v2 (`winget install Amazon.AWSCLI`) and AWS SAM CLI (`winget install Amazon.SAM-CLI`)
2. Configure credentials: `aws configure` (region `ap-south-1`)

Then run:

```bash
npm run deploy:aws
```

This builds and deploys the SAM stack (`carton-scanner`), seeds demo data, creates the Cognito user (`ANMOL` / `Pack@2026`), writes `frontend/.env.production`, builds `frontend/dist`, and packages `frontend-dist.zip` for AWS Amplify Hosting. See [backend/DEPLOY.md](backend/DEPLOY.md) for Amplify SPA rewrite setup.
