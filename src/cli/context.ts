import { readFile } from 'node:fs/promises';
import { setting } from '../environment.ts';

/** The configuration file in effect: `--config`, else `$PHAEDRA_CONFIG`, else `gateway.json`. */
export const configPath = () => setting('CONFIG') || 'gateway.json';

export async function readConfigFile(path = configPath()): Promise<Record<string, unknown>> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch {
    throw Error('Cannot read ' + path + "; run 'phaedra init' to create it");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw Error(path + ' is not valid JSON');
  }
}

/** True inside the `bun build --compile` executable rather than a source checkout. */
export const compiled = Bun.main.includes('$bunfs') || Bun.main.includes('~BUN');

/** How to invoke a command in this distribution, for hints printed to the user. */
export const invoke = (command: string) => (compiled ? 'phaedra ' : 'bun run ') + command;

/** Waits for Ctrl+C / SIGTERM. */
export const untilSignal = (extra?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const done = () => {
      process.off('SIGINT', done);
      process.off('SIGTERM', done);
      resolve();
    };
    process.on('SIGINT', done);
    process.on('SIGTERM', done);
    if (extra?.aborted) done();
    extra?.addEventListener('abort', done, { once: true });
  });

export function urls(port: number) {
  const root = 'http://127.0.0.1:' + port;
  return { root, api: root + '/v1', console: root + '/', docs: root + '/docs' };
}
