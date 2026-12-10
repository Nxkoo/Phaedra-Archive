import { setting } from './environment.ts';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createGateway } from './http/app.ts';
import { validateConfig } from './contracts.ts';
import { acquireStateLock } from './lock.ts';
import { applyLocalCredentials } from './local-credentials.ts';

export interface StartOptions {
  /** Overrides `port` from the configuration file. */
  port?: number;
}

/**
 * Loads configuration and credentials, takes the state locks and starts listening on
 * 127.0.0.1. Resolves once the socket is bound; `close()` drains and releases everything.
 */
export async function startGateway({ port }: StartOptions = {}) {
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
      port: port ?? config.port ?? 8787,
      idleTimeout: 0,
      maxRequestBodySize: 1024 * 1024,
      fetch: gateway.app.fetch,
    });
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
    // Always defined for a TCP listener (Bun types it optional for unix sockets).
    return { port: server.port as number, close };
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
