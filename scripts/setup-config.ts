import { preset } from '../src/catalog.ts';
import { loopback, validateConfig, type ProviderConfig, type PublicConfig } from '../src/contracts.ts';

export interface SetupSelection {
  provider: string;
  model: string;
  baseUrl?: string;
  tokenEnv?: string;
  localInference?: boolean;
  authorized: boolean;
  free: boolean;
}

export function initialConfig(selection: SetupSelection, token: string): PublicConfig {
  const { provider, model, baseUrl, tokenEnv, localInference, authorized, free } = selection;
  const p: ProviderConfig =
    provider === 'custom'
      ? { id: 'custom', type: 'openai', baseUrl: baseUrl ?? '', models: [model], free }
      : preset(provider, model);
  if (baseUrl !== undefined) p.baseUrl = baseUrl;
  if (tokenEnv !== undefined) {
    if (tokenEnv) p.tokenEnv = tokenEnv;
    else delete p.tokenEnv;
  }
  p.localInference =
    p.type === 'openai' && loopback(p.baseUrl) && (localInference ?? p.localInference) === true;
  p.authorized = authorized;
  p.free = free;
  if (p.type === 'opencode') {
    p.approximate = true;
    p.capabilities = {
      streaming: false,
      tools: false,
      jsonSchema: false,
      jsonObject: true,
      multimodal: false,
    };
  }
  const config: PublicConfig = {
    port: 8787,
    maxConcurrent: 1,
    maxQueue: 12,
    timeoutMs: 60000,
    totalTimeoutMs: 65000,
    maxAttempts: 3,
    allowCloudFallback: false,
    providers: [p],
  };
  validateConfig({ ...config, token });
  return config;
}
