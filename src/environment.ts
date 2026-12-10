export type Setting = 'TOKEN' | 'CONFIG' | 'STATE' | 'DASHBOARD';

export function setting(name: Setting, env: Record<string, string | undefined> = process.env) {
  return env['PHAEDRA_' + name];
}
