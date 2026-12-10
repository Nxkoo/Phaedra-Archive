import type { FetchLike, GatewayConfig } from '../contracts.ts';
import type { Candidate, Scheduler, UsageStore } from '../runtime.ts';

/** Everything a route module needs, built once per gateway instance in `createGateway`. */
export interface GatewayContext {
  config: GatewayConfig;
  models: Candidate[];
  aliases: Map<string, Candidate[]>;
  ids: string[];
  store: UsageStore;
  scheduler: Scheduler;
  fetcher: FetchLike;
  clock: () => number;
  dashboardRoot: string;
}
