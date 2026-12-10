import { mkdirSync, openSync, writeFileSync, closeSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
const code = (e: unknown) => (e instanceof Error && 'code' in e ? e.code : undefined);
export function acquireStateLock(path: string) {
  const lock = path + '.lock';
  mkdirSync(dirname(lock), { recursive: true });
  let fd: number;
  try {
    fd = openSync(lock, 'wx', 0o600);
  } catch (e) {
    if (code(e) === 'EEXIST')
      throw Error('Usage state is locked; stop the other gateway before removing a stale lock');
    throw e;
  }
  try {
    writeFileSync(fd, String(process.pid) + '\n');
  } catch (e) {
    closeSync(fd);
    unlinkSync(lock);
    throw e;
  }
  closeSync(fd);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    try {
      unlinkSync(lock);
    } catch (e) {
      if (code(e) !== 'ENOENT') throw e;
    }
  };
}
