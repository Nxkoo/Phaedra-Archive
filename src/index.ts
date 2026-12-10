import { startGateway } from './serve.ts';
import { runCommand } from './commands.ts';

const args = process.argv.slice(2);
if (args.length && args[0] !== 'serve') {
  await runCommand(args);
} else {
  const gateway = await startGateway();
  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    await gateway.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void close());
  process.on('SIGTERM', () => void close());
}
