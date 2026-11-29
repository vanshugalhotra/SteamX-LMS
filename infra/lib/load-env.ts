import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const rootEnvFile = new URL('../../.env', import.meta.url);

export function loadInfraEnv(): void {
  loadEnvFile(rootEnvFile);
}

export function loadEnvFile(envFile: URL): void {
  const filePath = fileURLToPath(envFile);
  if (existsSync(filePath)) {
    process.loadEnvFile(filePath);
  }
}
