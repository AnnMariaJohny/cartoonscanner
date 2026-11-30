// Helpers for scripts that talk to the deployed CloudFormation stack (uses the AWS CLI you already logged in with).
import { execFileSync } from 'node:child_process';

export function stackOutputs(stack: string, region?: string): Record<string, string> {
  const args = ['cloudformation', 'describe-stacks', '--stack-name', stack, '--query', 'Stacks[0].Outputs', '--output', 'json'];
  if (region) args.push('--region', region);
  let out: string;
  try {
    out = execFileSync('aws', args, { encoding: 'utf8' });
  } catch (e) {
    throw new Error(`Could not read stack "${stack}". Is the AWS CLI logged in, and did "sam deploy" finish? ${(e as Error).message}`);
  }
  const map: Record<string, string> = {};
  for (const o of JSON.parse(out) as { OutputKey: string; OutputValue: string }[]) map[o.OutputKey] = o.OutputValue;
  return map;
}

/** Sets the *_TABLE environment variables from the stack outputs. */
export function applyTableEnv(o: Record<string, string>) {
  const m: Record<string, string> = {
    PLANNINGS_TABLE: 'TablePlannings', CARTONS_TABLE: 'TableCartons', CARTON_TAGS_TABLE: 'TableCartonTags',
    OUTER_CARTONS_TABLE: 'TableOuterCartons', PRICE_TAGS_TABLE: 'TablePriceTags', SAVE_REQUESTS_TABLE: 'TableSaveRequests',
    CARTON_TYPES_TABLE: 'TableCartonTypes', SUPERVISORS_TABLE: 'TableSupervisors', SCAN_ERRORS_TABLE: 'TableScanErrors',
    COUNTERS_TABLE: 'TableCounters',
  };
  for (const [env, key] of Object.entries(m)) {
    if (!o[key]) throw new Error(`Stack output ${key} is missing. Deploy the latest template.yaml.`);
    process.env[env] = o[key];
  }
}

export const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
