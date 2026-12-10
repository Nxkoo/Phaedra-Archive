import { setting } from '../src/environment.ts';
import { readLocalCredentials } from '../src/local-credentials.ts';
try {
  const token = readLocalCredentials()?.PHAEDRA_TOKEN ?? setting('TOKEN');
  if (!token) throw Error('Run bun run setup first');
  console.log(token);
} catch (e) {
  console.error(e instanceof Error ? e.message : 'Token unavailable');
  process.exitCode = 1;
}
