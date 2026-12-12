import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** CLI entry point for lifecycle scripts. */
const COMMANDS: Record<string, string> = {
  deploy: './deploy.ts',
  stop: './stop.ts',
  start: './start.ts',
  destroy: './destroy.ts',
  'destroy-data': './destroy-data.ts',
  'destroy-all': './destroy-all.ts',
  'create-admin': './create-admin.ts',
  status: './status.ts',
  'media-smoke': './media-smoke.ts',
};

const command = process.argv[2];
if (!command || !(command in COMMANDS)) {
  console.error(
    `Unknown command: ${command ?? '(none)'}.\nAvailable commands: ${Object.keys(COMMANDS).join(', ')}`,
  );
  process.exit(1);
}

const startedAt = Date.now();
const scriptPath = fileURLToPath(new URL(COMMANDS[command]!, import.meta.url));
const result = spawnSync(
  process.execPath,
  ['--import', 'tsx', scriptPath, ...process.argv.slice(3)],
  {
    stdio: 'inherit',
    windowsHide: true,
  },
);
const elapsedSeconds = (Date.now() - startedAt) / 1000;
const elapsedMinutes = Math.floor(elapsedSeconds / 60);
const elapsedRemainder = elapsedSeconds - elapsedMinutes * 60;
console.log(
  `Elapsed time: ${elapsedSeconds.toFixed(1)}s (${elapsedMinutes}m ${elapsedRemainder.toFixed(1)}s)`,
);
process.exitCode = result.status ?? 1;
