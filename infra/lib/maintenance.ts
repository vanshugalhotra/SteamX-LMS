/** Maintenance flag: the CloudFront functions in lib/edge read it, scripts/maintenance.ts writes it. */
import { readFileSync } from 'node:fs';

/**
 * Key in the CloudFront KeyValueStore; present = maintenance is on. The functions cannot import this or the
 * bypass name, so they repeat both as text; edge-maintenance.spec.ts fails when they differ.
 */
export const MAINTENANCE_KEY = 'maintenance';
/** Name of both the link parameter and the cookie that let the operator in. */
export const MAINTENANCE_BYPASS = 'maintenance-bypass';
export const MAINTENANCE_STORE_OUTPUT = 'MaintenanceStoreArn';

const MAX_DURATION_MINUTES = 24 * 60;
const USAGE = 'Usage: pnpm infra:maintenance --<env> on [--for 90m|2h] | off | status';

export interface MaintenanceState {
  /** Shown as a countdown. It never reopens the site. */
  endsAt: number | null;
  bypassToken: string;
}

export type MaintenanceCommand =
  { action: 'on'; durationMinutes: number | null } | { action: 'off' } | { action: 'status' };

/** @throws Error with the usage text when the arguments are not understood. */
export function parseMaintenanceArgs(args: string[]): MaintenanceCommand {
  const [action, flag, duration, ...rest] = args;
  if ((action === 'off' || action === 'status') && flag === undefined) return { action };
  if (action === 'on' && flag === undefined) return { action, durationMinutes: null };
  if (action === 'on' && flag === '--for' && duration !== undefined && rest.length === 0) {
    return { action, durationMinutes: parseDurationMinutes(duration) };
  }
  throw new Error(USAGE);
}

function parseDurationMinutes(value: string): number {
  const match = /^(\d+)(m|h)$/.exec(value);
  const minutes = match ? Number(match[1]) * (match[2] === 'h' ? 60 : 1) : 0;
  if (minutes < 1 || minutes > MAX_DURATION_MINUTES) {
    throw new Error(`--for must be between 1m and 24h, such as 90m or 2h. ${USAGE}`);
  }
  return minutes;
}

/**
 * Source of the page function, with maintenance.html embedded so the page needs no origin. Comments and
 * spare spaces are dropped because function code is limited to 10 KB. This is plain text replacement, so in
 * both files a `//` comment needs its own line, and a string must not have spaces around code punctuation.
 */
export function spaRewriteSource(): string {
  const source = readEdgeFile('spa-rewrite.js')
    .replace(/^\s*\/\/.*\n/gm, '')
    .replace(/^\s+/gm, '')
    .replace(/ ?([{}=:,?]) ?/g, '$1');
  const page = readEdgeFile('maintenance.html')
    .replace(/<!--[^]*?-->|\/\*[^]*?\*\//g, '')
    .replace(/^\s*\/\/.*\n/gm, '')
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .replace(/ \/>/g, '/>')
    .replace(/<style>.*<\/style>/, (css) =>
      css
        .replace(/ ?([{};:,]) ?/g, '$1')
        .replace(/;}/g, '}')
        .replace(/\b0\./g, '.'),
    )
    .replace(/<script>.*<\/script>/, (js) => js.replace(/ ?([{}();:,=+*/%!<>?-]) ?/g, '$1'));
  // Single quotes: the page is full of double quotes, and each would need a backslash.
  const literal = `'${page.replace(/[\\']/g, '\\$&')}'`;
  return source.replace('__MAINTENANCE_PAGE__', () => literal);
}

function readEdgeFile(name: string): string {
  return readFileSync(new URL(`./edge/${name}`, import.meta.url), 'utf8');
}
