import { setting } from './environment.ts';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createGateway } from './gateway.ts';
import { validateConfig } from './contracts.ts';
import { acquireStateLock } from './lock.ts';
import { applyLocalCredentials } from './local-credentials.ts';

export async function startGateway() {
  applyLocalCredentials();
  const raw = JSON.parse(await readFile(setting('CONFIG') || 'gateway.json', 'utf8'));
  const requested = setting('STATE') || raw.stateFile || 'state/usage.sqlite';
  if (typeof requested !== 'string') throw Error('Invalid state file');
  const stateFile = requested.endsWith('.json') ? requested.slice(0, -5) + '.sqlite' : requested;
  const legacyStateFile =
    raw.legacyStateFile || (requested.endsWith('.json') ? requested : join(dirname(stateFile), 'usage.json'));
  const config = validateConfig({ ...raw, token: setting('TOKEN'), stateFile, legacyStateFile });
  const legacyUnlock = existsSync(legacyStateFile) ? acquireStateLock(legacyStateFile) : () => {};
  let unlock: () => void;
  try {
    unlock = acquireStateLock(stateFile);
  } catch (e) {
    legacyUnlock();
    throw e;
  }
  const release = () => {
    unlock();
    legacyUnlock();
  };
  process.once('exit', release);
  let gateway: ReturnType<typeof createGateway> | undefined;
  try {
    gateway = createGateway(config);
    const server = Bun.serve({
      hostname: '127.0.0.1',
      port: config.port ?? 8787,
      idleTimeout: 0,
      maxRequestBodySize: 1024 * 1024,
      fetch: gateway.app.fetch,
    });
    console.log('Phaedra: http://127.0.0.1:' + server.port + '/v1');
    let closing: Promise<void> | undefined;
    const close = () =>
      (closing ??= (async () => {
        try {
          await server.stop(true);
        } finally {
          try {
            gateway?.close();
          } finally {
            release();
            process.removeListener('exit', release);
          }
        }
      })());
    return { port: server.port, close };
  } catch (e) {
    try {
      gateway?.close();
    } finally {
      release();
      process.removeListener('exit', release);
    }
    throw e;
  }
}
