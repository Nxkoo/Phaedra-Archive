import { setting } from './environment.ts';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { preset, presets, inspectProvider } from './catalog.ts';
import { validateConfig } from './contracts.ts';
import { applyLocalCredentials } from './local-credentials.ts';
export async function runCommand(args: string[]) {
  const [command, name, model] = args;
  if (command === 'token') {
    console.log(randomBytes(32).toString('hex'));
    return;
  }
  if (command === 'presets') {
    console.log(JSON.stringify(presets, null, 2));
    return;
  }
  if (command === 'preset') {
    console.log(JSON.stringify(preset(name, model), null, 2));
    return;
  }
  if (command === 'doctor') {
    applyLocalCredentials();
    const raw = JSON.parse(await readFile(setting('CONFIG') || 'gateway.json', 'utf8'));
    const c = validateConfig({ ...raw, token: setting('TOKEN') });
    const results = await Promise.all(c.providers.map((p) => inspectProvider(p)));
    console.log(JSON.stringify({ providers: results }, null, 2));
    if (results.some((r) => !['reachable', 'manual-discovery'].includes(r.status) || r.missingModels?.length))
      process.exitCode = 1;
    return;
  }
  console.log('Usage: phaedra serve | token | presets | preset <provider> <exact-model-id> | doctor');
  if (command && !['help', '--help', '-h'].includes(command)) process.exitCode = 1;
}
