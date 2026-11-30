import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const stack = arg('--stack', 'carton-scanner');
const region = arg('--region', 'ap-south-1');
const siteUrl = arg('--site-url', '*');
const demoData = arg('--demo-data', 'true');
const alertEmail = arg('--alert-email', '');
const username = arg('--username', 'ANMOL');
const password = arg('--password', 'Pack@2026');

const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';
const root = process.cwd();
const backendDir = resolve(root, 'backend');
const frontendDir = resolve(root, 'frontend');

function run(cmd, cmdArgs, cwd = root) {
  console.log(`\n> ${cmd} ${cmdArgs.join(' ')}`);
  const res = spawnSync(cmd, cmdArgs, { cwd, stdio: 'inherit', shell: isWin });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function checkCli(cmd, cmdArgs, installHint) {
  const res = spawnSync(cmd, cmdArgs, { stdio: 'pipe', shell: isWin, encoding: 'utf8' });
  if (res.status !== 0) {
    console.error(`\nMissing or unconfigured prerequisite: ${cmd} ${cmdArgs.join(' ')}`);
    console.error(installHint);
    process.exit(1);
  }
}

console.log('Checking AWS prerequisites...');
checkCli('aws', ['--version'], 'Install AWS CLI v2: winget install Amazon.AWSCLI');
checkCli('sam', ['--version'], 'Install AWS SAM CLI: winget install Amazon.SAM-CLI');
checkCli('aws', ['sts', 'get-caller-identity'], 'Configure AWS credentials: aws configure');

console.log(`\nDeploying stack "${stack}" in ${region}...`);
run(npm, ['test'], backendDir);
run('sam', ['build'], backendDir);
run(
  'sam',
  [
    'deploy',
    '--stack-name', stack,
    '--region', region,
    '--capabilities', 'CAPABILITY_IAM',
    '--resolve-s3',
    '--no-confirm-changeset',
    '--no-fail-on-empty-changeset',
    '--parameter-overrides',
    `SiteUrl=${siteUrl}`,
    `DemoData=${demoData}`,
    ...(alertEmail ? [`AlertEmail=${alertEmail}`] : []),
  ],
  backendDir,
);

if (demoData === 'true') {
  run(npm, ['run', 'seed', '--', '--stack', stack, '--region', region, '--demo'], backendDir);
}

run(
  npm,
  ['run', 'create-user', '--', '--stack', stack, '--region', region, '--username', username, '--password', password],
  backendDir,
);

const rawOutputs = execFileSync(
  'aws',
  ['cloudformation', 'describe-stacks', '--stack-name', stack, '--region', region, '--query', 'Stacks[0].Outputs', '--output', 'json'],
  { encoding: 'utf8', shell: isWin },
);
const outputs = Object.fromEntries(
  JSON.parse(rawOutputs).map((o) => [o.OutputKey, o.OutputValue]),
);

const envContent = [
  'VITE_USE_MOCKS=false',
  `VITE_API_URL=${outputs.ApiUrl}`,
  `VITE_COGNITO_REGION=${region}`,
  `VITE_USER_POOL_CLIENT_ID=${outputs.UserPoolClientId}`,
  '',
].join('\n');

writeFileSync(resolve(frontendDir, '.env.production'), envContent, 'utf8');
console.log('\nWrote frontend/.env.production:');
console.log(envContent);

run(npm, ['run', 'build'], frontendDir);

const distZip = resolve(root, 'frontend-dist.zip');
if (isWin) {
  run('powershell', [
    '-NoProfile',
    '-Command',
    `Compress-Archive -Path "${resolve(frontendDir, 'dist', '*')}" -DestinationPath "${distZip}" -Force`,
  ]);
} else {
  run('zip', ['-r', distZip, '.'], resolve(frontendDir, 'dist'));
}

console.log('\nAWS backend deployed and frontend bundle ready!');
console.log(`Upload ${distZip} to AWS Amplify Console (Deploy without Git provider) and add the SPA rewrite rule from backend/DEPLOY.md.`);
