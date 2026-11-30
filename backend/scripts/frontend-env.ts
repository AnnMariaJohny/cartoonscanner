// Prints the lines to put in the frontend's .env.production, taken from the deployed stack.
//   npm run frontend-env -- --stack carton-scanner
import { execFileSync } from 'node:child_process';
import { arg, stackOutputs } from './stack';

const region = arg('--region') ?? (() => { try { return execFileSync('aws', ['configure', 'get', 'region'], { encoding: 'utf8' }).trim(); } catch { return ''; } })();
const o = stackOutputs(arg('--stack') ?? 'carton-scanner', arg('--region'));
console.log(`VITE_USE_MOCKS=false
VITE_API_URL=${o.ApiUrl}
VITE_COGNITO_REGION=${region || 'ap-south-1'}
VITE_USER_POOL_CLIENT_ID=${o.UserPoolClientId}`);
