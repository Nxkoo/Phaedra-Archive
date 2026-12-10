import test from './helpers.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const entry = resolve('src/index.ts');

test('serve, status and stop manage one gateway end to end', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'phaedra-lifecycle-'));
  writeFileSync(
    join(dir, 'gateway.json'),
    JSON.stringify({
      port: 0,
      providers: [
        { id: 'local', type: 'openai', baseUrl: 'http://127.0.0.1:9/v1', models: ['m'], free: true },
      ],
    }),
  );
  const env: Record<string, string | undefined> = {
    ...process.env,
    PHAEDRA_TOKEN: 'lifecycle-test-token-not-a-secret',
    NO_COLOR: '1',
  };
  delete env.PHAEDRA_CONFIG;
  delete env.PHAEDRA_STATE;
  const cli = (...args: string[]) => {
    const r = Bun.spawnSync([process.execPath, entry, ...args], {
      cwd: dir,
      env,
      stdout: 'pipe',
      stderr: 'pipe',
    });
    return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() };
  };
  const server = Bun.spawn([process.execPath, entry, 'serve', '--log-format', 'json'], {
    cwd: dir,
    env,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  t.after(async () => {
    server.kill();
    await server.exited;
    rmSync(dir, { recursive: true, force: true });
  });

  const reader = server.stdout.getReader();
  let banner = '';
  const deadline = Date.now() + 10000;
  while (!/\/v1/.test(banner) && Date.now() < deadline) {
    const chunk = await reader.read();
    if (chunk.done) break;
    banner += new TextDecoder().decode(chunk.value);
  }
  reader.releaseLock();
  assert.match(banner, /http:\/\/127\.0\.0\.1:\d+\/v1/);

  const running = cli('status', '--json');
  assert.equal(running.code, 0, running.out);
  assert.equal(JSON.parse(running.out).info.pid, server.pid);

  const second = cli('serve');
  assert.equal(second.code, 1);
  assert.match(second.out, /already running \(PID \d+ at http:\/\/127\.0\.0\.1:\d+\)/);

  const stopped = cli('stop');
  assert.equal(stopped.code, 0, stopped.out);
  assert.equal(await server.exited, 0);
  const stderr = await new Response(server.stderr).text();
  assert.match(stderr, /"msg":"shutdown requested"/);
  assert.match(stderr, /"msg":"gateway stopped"/);

  assert.equal(cli('status').code, 3);
  assert.equal(cli('stop').code, 0);
});
