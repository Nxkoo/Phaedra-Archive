import { runCommand } from './commands.ts';

runCommand(process.argv.slice(2)).catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : 'CLI failed');
  process.exitCode = 1;
});
