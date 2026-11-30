// Creates (or resets) a login for the app in the deployed Cognito user pool.
//   npm run create-user -- --stack carton-scanner --username ANMOL --password 'Pack@2026'
// Rules (same as the login page): username 3-30 of A-Z a-z 0-9 . _ -  |  password 8-64, upper + lower + number, no spaces.
import { execFileSync } from 'node:child_process';
import { arg, stackOutputs } from './stack';

const stack = arg('--stack') ?? 'carton-scanner';
const username = arg('--username');
const password = arg('--password');
const region = arg('--region');
if (!username || !password) {
  console.error('Usage: npm run create-user -- --stack <stack> --username <name> --password <password>');
  process.exit(1);
}
if (!/^[A-Za-z0-9._-]{3,30}$/.test(username)) throw new Error('Username: 3-30 of A-Z a-z 0-9 . _ -');
if (password.length < 8 || password.length > 64 || /\s/.test(password) || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
  throw new Error('Password: 8-64 characters, with an uppercase letter, a lowercase letter and a number, no spaces');
}

const pool = stackOutputs(stack, region).UserPoolId;
const aws = (...a: string[]) => execFileSync('aws', [...a, ...(region ? ['--region', region] : [])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
try {
  aws('cognito-idp', 'admin-create-user', '--user-pool-id', pool, '--username', username, '--message-action', 'SUPPRESS');
  console.log(`Created user ${username}`);
} catch (e) {
  if (!String((e as { stderr?: string }).stderr).includes('UsernameExistsException')) throw e;
  console.log(`User ${username} already exists, resetting its password`);
}
aws('cognito-idp', 'admin-set-user-password', '--user-pool-id', pool, '--username', username, '--password', password, '--permanent');
console.log('Done. Sign in with that username and password.');
