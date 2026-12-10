import { startGateway } from '../../server.ts';
import { urls, untilSignal } from '../context.ts';
import { dim } from '../output.ts';
import { UsageError, type Command } from '../program.ts';

export const serve: Command = {
  name: 'serve',
  summary: 'Start the gateway on 127.0.0.1 (default command)',
  description:
    'Serves the API, the console and the API reference until Ctrl+C.\n' +
    "Providers must already be running; use 'phaedra up' to also manage a local OpenCode server.",
  flags: [
    { name: 'port', short: 'p', value: '<port>', description: 'Listen port (overrides config `port`)' },
  ],
  examples: ['phaedra serve', 'phaedra serve --port 9000 --config ./gateway.json'],
  async run({ flags }) {
    let port: number | undefined;
    if (flags.port !== undefined) {
      port = Number(flags.port);
      if (!Number.isInteger(port) || port < 0 || port > 65535) throw new UsageError('Invalid --port');
    }
    const gateway = await startGateway({ port });
    const at = urls(gateway.port);
    // The API line is parsed by release checks; keep its format.
    console.log('Phaedra: ' + at.api);
    console.log(dim('Console: ' + at.console));
    console.log(dim('Docs:    ' + at.docs));
    await untilSignal();
    await gateway.close();
    // Match the previous entrypoint: once drained, exit even if a stray handle lingers.
    process.exit(0);
  },
};
