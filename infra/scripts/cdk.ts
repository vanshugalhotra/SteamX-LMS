/** infra:synth / infra:diff --<env> [stack...] — Run read-only cdk synth or diff for one environment. */
import { run, selectEnvironment } from './helpers.js';

const READ_ONLY_COMMANDS = ['synth', 'diff'];

const { config, args } = selectEnvironment({ allowProtected: true });
const [command, ...rest] = args;
if (!command || !READ_ONLY_COMMANDS.includes(command)) {
  console.error(`Usage: tsx scripts/cdk.ts <${READ_ONLY_COMMANDS.join('|')}> --<env> [stack...]`);
  process.exit(1);
}

try {
  run(`pnpm exec cdk ${command} -c env=${config.envName} ${rest.join(' ')}`.trim());
} catch (error: unknown) {
  // cdk already printed its output; keep its exit code (diff exits non-zero when there are differences).
  const status =
    typeof error === 'object' && error !== null && 'status' in error ? error.status : 1;
  process.exit(typeof status === 'number' ? status : 1);
}
