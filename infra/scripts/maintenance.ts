/** infra:maintenance --<env> on [--for 90m] | off | status — Show or remove the maintenance page. */
import type { EnvConfig } from '../lib/environments/types.js';
import {
  MAINTENANCE_BYPASS,
  parseMaintenanceArgs,
  type MaintenanceState,
} from '../lib/maintenance.js';
import { confirmAction, selectEnvironment } from './helpers.js';
import {
  findMaintenanceStore,
  readMaintenance,
  turnMaintenanceOff,
  turnMaintenanceOn,
} from './maintenance-flag.js';

function formatIst(time: number): string {
  const text = new Date(time).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return `${text} IST`;
}

function printState(config: EnvConfig, state: MaintenanceState | null): void {
  if (!state) {
    console.log(`\nMaintenance is OFF on ${config.envName}.`);
    return;
  }
  console.log(`\nMaintenance is ON on ${config.envName}.`);
  console.log(`  Timer: ${state.endsAt === null ? 'none' : `ends ${formatIst(state.endsAt)}`}`);
  console.log(
    `  Your way in (keep it private): ${config.appOrigin}/?${MAINTENANCE_BYPASS}=${state.bypassToken}`,
  );
}

async function main(): Promise<void> {
  const { config, args } = selectEnvironment({ allowProtected: true });
  const command = parseMaintenanceArgs(args);

  const storeArn = findMaintenanceStore(config);
  if (!storeArn) {
    throw new Error(
      `Maintenance mode is not deployed yet. Run pnpm infra:deploy --${config.envName} foundation first.`,
    );
  }

  if (command.action === 'status') {
    printState(config, readMaintenance(config, storeArn));
    return;
  }

  if (command.action === 'off') {
    if (!readMaintenance(config, storeArn)) {
      printState(config, null);
      return;
    }
    await confirmAction(config, 'Turn maintenance off', [
      'Reopens the site for every school within seconds. Check it through the bypass link first.',
      'The bypass link stops working.',
    ]);
    turnMaintenanceOff(config, storeArn);
    printState(config, null);
    return;
  }

  const { durationMinutes } = command;
  await confirmAction(config, 'Turn maintenance on', [
    'Every school sees the maintenance page within seconds, until you run off.',
    durationMinutes === null
      ? 'No timer is shown.'
      : `The timer ends about ${formatIst(Date.now() + durationMinutes * 60_000)}. It does not reopen the site.`,
  ]);
  const endsAt = durationMinutes === null ? null : Date.now() + durationMinutes * 60_000;
  printState(config, turnMaintenanceOn(config, storeArn, endsAt));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
