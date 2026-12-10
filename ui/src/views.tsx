import { useMemo, useState } from 'react';
import {
  Button,
  CodeTabs,
  CopyButton,
  Detail,
  Empty,
  Icon,
  Inspector,
  Panel,
  Pill,
  RunStatus,
} from './components.tsx';
import type { Catalog, Metrics } from './api.ts';
import type { ConsoleState, Run } from './use-console.ts';

export type Selection = { kind: 'provider' | 'model'; id: string } | { kind: 'run'; id: number };
const integer = (value: number) => value.toLocaleString('en-US');
const duration = (value?: number) => (value === undefined ? '—' : integer(value) + ' ms');
const time = (value: number) =>
  new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const average = (p: Metrics['providers'][number]) =>
  p.attempts ? duration(Math.round(p.totalLatencyMs / p.attempts)) : '—';

function UsageMeter({ label, value, total }: { label: string; value?: number; total?: number }) {
  return (
    <div className="space-y-3">
      <div className="flex justify-between gap-4 text-xs">
        <span className="text-muted">{label}</span>
        <span className="font-mono tabular-nums">
          {value ?? '—'} / {total ?? '—'}
        </span>
      </div>
      <progress aria-label={label} value={value ?? 0} max={Math.max(1, total ?? 1)} />
    </div>
  );
}

export function Providers({
  state,
  inspect,
  compact = false,
}: {
  state: ConsoleState;
  inspect: (selection: Selection) => void;
  compact?: boolean;
}) {
  const [query, setQuery] = useState('');
  const providers = (state.metrics?.providers ?? []).filter((p) =>
    p.id.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <Panel
      title="Providers"
      description={
        compact
          ? 'Usage and availability across your configured endpoints.'
          : 'Local counters, cost policies and upstream responses.'
      }
      action={
        !compact && (
          <div className="relative w-full sm:w-56">
            <Icon name="search" className="pointer-events-none absolute top-3 left-3 size-4 text-muted" />
            <input
              aria-label="Filter providers"
              placeholder="Filter providers…"
              className="field pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )
      }
    >
      {providers.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Provider</th>
                <th scope="col">Policy</th>
                <th scope="col">Attempts</th>
                <th scope="col">Success</th>
                <th scope="col">Errors</th>
                <th scope="col">Latency</th>
                <th scope="col">Last HTTP</th>
                <th scope="col">
                  <span className="sr-only">Inspect</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {providers.map((p) => (
                <tr key={p.id}>
                  <td>
                    <button className="data-link" onClick={() => inspect({ kind: 'provider', id: p.id })}>
                      <Icon name="providers" className="size-4 text-muted" />
                      {p.id}
                    </button>
                  </td>
                  <td>
                    <Pill>{p.free ? 'Zero-cost' : 'Paid'}</Pill>
                  </td>
                  <td className="font-mono">{integer(p.attempts)}</td>
                  <td className="font-mono">{integer(p.success)}</td>
                  <td className="font-mono">{integer(p.failures)}</td>
                  <td className="whitespace-nowrap font-mono">{average(p)}</td>
                  <td>{p.lastStatus ?? '—'}</td>
                  <td>
                    <button
                      className="rounded p-1 text-muted hover:text-ink"
                      aria-label={'Inspect ' + p.id}
                      onClick={() => inspect({ kind: 'provider', id: p.id })}
                    >
                      <Icon name="arrow" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          icon="providers"
          title={state.connected ? 'No matching providers' : 'No provider data'}
          text={
            state.connected
              ? 'Adjust your filter or add a provider to gateway.json.'
              : 'Connect to a local gateway to see provider metrics.'
          }
        />
      )}
      <div className="border-t border-line px-5 py-3 text-[11px] text-muted">
        Attempt counters are local measurements, not upstream balances or billing guarantees.
      </div>
    </Panel>
  );
}
export function Activity({
  state,
  inspect,
  compact = false,
}: {
  state: ConsoleState;
  inspect: (selection: Selection) => void;
  compact?: boolean;
}) {
  const runs = compact ? state.runs.slice(0, 5) : state.runs;
  return (
    <Panel
      title="Recent requests"
      description="Inference requests from this browser session."
      action={<Pill>{state.runs.length} recorded</Pill>}
    >
      {runs.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Model</th>
                <th scope="col">Status</th>
                <th scope="col">Duration</th>
                <th scope="col">Time</th>
                <th scope="col">
                  <span className="sr-only">Inspect</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td className="max-w-72">
                    <button
                      className="data-link break-all"
                      onClick={() => inspect({ kind: 'run', id: r.id })}
                    >
                      {r.request.model}
                    </button>
                  </td>
                  <td>
                    <RunStatus run={r} />
                  </td>
                  <td className="font-mono whitespace-nowrap">{duration(r.duration)}</td>
                  <td className="font-mono whitespace-nowrap">{time(r.startedAt)}</td>
                  <td>
                    <button
                      className="rounded p-1 text-muted hover:text-ink"
                      aria-label={'Inspect request ' + r.id}
                      onClick={() => inspect({ kind: 'run', id: r.id })}
                    >
                      <Icon name="arrow" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          icon="activity"
          title="No requests in this session"
          text="Run an inference in Playground to inspect its response, duration and request payload."
        />
      )}
      <div className="border-t border-line px-5 py-3 text-[11px] text-muted">
        Only the latest 20 playground requests are kept in memory. Disconnecting or reloading clears them.
      </div>
    </Panel>
  );
}
export function Overview({
  state,
  inspect,
  go,
}: {
  state: ConsoleState;
  inspect: (selection: Selection) => void;
  go: (page: 'providers' | 'models' | 'playground') => void;
}) {
  const total = (key: 'attempts' | 'success' | 'failures' | 'promptTokens' | 'completionTokens') =>
    state.metrics?.providers.reduce((sum, p) => sum + p[key], 0);
  const attempts = total('attempts'),
    successes = total('success'),
    failures = total('failures');
  const tokens = state.metrics ? (total('promptTokens') ?? 0) + (total('completionTokens') ?? 0) : undefined;
  const cards = [
    { label: 'Total attempts', value: attempts, hint: 'Persisted gateway counters' },
    {
      label: 'Successful',
      value: successes,
      hint: attempts
        ? (((successes ?? 0) / attempts) * 100).toFixed(1) + '% of attempts'
        : 'No rate available',
    },
    { label: 'Failed', value: failures, hint: 'Upstream or request failures' },
    { label: 'Measured tokens', value: tokens, hint: 'Reported input + output' },
  ];
  return (
    <div className="space-y-5">
      <section
        className="panel grid grid-cols-2 lg:grid-cols-4 divide-x divide-line"
        aria-label="Gateway metrics"
      >
        {cards.map((c, i) => (
          <div
            className={'min-w-0 px-5 py-5 ' + (i > 1 ? 'border-t border-line lg:border-t-0' : '')}
            key={c.label}
          >
            <p className="text-xs text-muted">{c.label}</p>
            <p className="mt-3 break-all text-[29px] font-medium tracking-[-0.05em] tabular-nums">
              {c.value === undefined ? '—' : integer(c.value)}
            </p>
            <p className="mt-2 text-[11px] text-muted">{c.hint}</p>
          </div>
        ))}
      </section>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel
          title="Runtime"
          description="Current scheduler snapshot"
          action={<Pill active={state.connected}>{state.connected ? 'Connected' : 'Offline'}</Pill>}
        >
          <div className="space-y-6 p-5">
            <UsageMeter
              label="Active requests"
              value={state.metrics?.scheduler.active}
              total={state.metrics?.scheduler.maxConcurrent}
            />
            <UsageMeter
              label="Queued requests"
              value={state.metrics?.scheduler.queued}
              total={state.metrics?.scheduler.maxQueue}
            />
          </div>
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-muted">
            <span>Snapshot</span>
            <span className="font-mono">{state.updated ? time(state.updated) : 'Not connected'}</span>
          </div>
        </Panel>
        <Panel title="Model catalog" description="Configured inference endpoints">
          <div className="grid grid-cols-2 gap-4 p-5">
            <div>
              <p className="text-xs text-muted">Models</p>
              <p className="mt-2 text-2xl tabular-nums">{state.catalog?.models.length ?? '—'}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Virtual routes</p>
              <p className="mt-2 text-2xl tabular-nums">{state.catalog?.routes.length ?? '—'}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Local models</p>
              <p className="mt-2 text-lg tabular-nums">
                {state.catalog?.models.filter((m) => m.localInference).length ?? '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">Cloud / relay</p>
              <p className="mt-2 text-lg tabular-nums">
                {state.catalog?.models.filter((m) => !m.localInference).length ?? '—'}
              </p>
            </div>
          </div>
          <div className="border-t border-line px-5 py-3">
            <button
              className="flex items-center gap-2 text-xs text-muted hover:text-ink"
              onClick={() => go('models')}
            >
              View catalog <Icon name="arrow" className="size-3" />
            </button>
          </div>
        </Panel>
      </div>
      <Providers state={state} inspect={inspect} compact />
      <Activity state={state} inspect={inspect} compact />
    </div>
  );
}
export function Models({
  state,
  inspect,
  tryModel,
}: {
  state: ConsoleState;
  inspect: (selection: Selection) => void;
  tryModel: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'local' | 'cloud'>('all');
  const models = useMemo(
    () =>
      (state.catalog?.models ?? []).filter(
        (m) =>
          (filter === 'all' || m.localInference === (filter === 'local')) &&
          (m.id + ' ' + m.provider).toLowerCase().includes(query.toLowerCase()),
      ),
    [state.catalog, filter, query],
  );
  return (
    <div className="space-y-5">
      <Panel
        title="Models"
        description="Exact model IDs advertised by the gateway."
        action={<Pill>{state.catalog?.models.length ?? 0} models</Pill>}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex gap-1" role="group" aria-label="Model location">
            {(['all', 'local', 'cloud'] as const).map((value) => (
              <button
                key={value}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className={
                  'rounded px-3 py-1.5 text-xs capitalize ' +
                  (filter === value ? 'bg-raised text-ink' : 'text-muted hover:text-ink')
                }
              >
                {value}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-60">
            <Icon name="search" className="pointer-events-none absolute top-3 left-3 size-4 text-muted" />
            <input
              aria-label="Search models"
              placeholder="Search models…"
              className="field pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
        {models.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Model ID</th>
                  <th scope="col">Provider</th>
                  <th scope="col">Location</th>
                  <th scope="col">Policy</th>
                  <th scope="col">Adapter</th>
                  <th scope="col">
                    <span className="sr-only">Try model</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {models.map((m) => (
                  <tr key={m.id}>
                    <td className="max-w-md">
                      <button
                        className="data-link break-all font-mono"
                        onClick={() => inspect({ kind: 'model', id: m.id })}
                      >
                        {m.id}
                      </button>
                    </td>
                    <td>{m.provider}</td>
                    <td>
                      <Pill>{m.localInference ? 'Local' : 'Cloud / relay'}</Pill>
                    </td>
                    <td>{m.free ? 'Zero-cost' : 'Paid'}</td>
                    <td>{m.type}</td>
                    <td>
                      <Button icon="playground" onClick={() => tryModel(m.id)}>
                        Try
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            icon="models"
            title="No models to display"
            text={
              state.connected
                ? 'Change the search or location filter.'
                : 'Connect to load the configured model catalog.'
            }
          />
        )}
      </Panel>
      <Panel title="Virtual routes" description="Ordered candidates for each routing policy.">
        {state.catalog?.routes.length ? (
          <div className="divide-y divide-line">
            {state.catalog.routes.map((route) => (
              <div key={route.id} className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="break-all font-mono text-sm">{route.id}</p>
                  <p className="mt-2 break-all text-xs leading-relaxed text-muted">
                    {route.candidates.join(' → ')}
                  </p>
                </div>
                <Button icon="playground" onClick={() => tryModel(route.id)}>
                  Try
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <Empty
            icon="models"
            title="No active virtual routes"
            text="Routes appear when eligible zero-cost models are configured."
          />
        )}
      </Panel>
    </div>
  );
}
export function Playground({
  state,
  inspect,
}: {
  state: ConsoleState;
  inspect: (selection: Selection) => void;
}) {
  const latest = state.runs[0];
  return (
    <div className="space-y-5">
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title="Request" description="POST /v1/chat/completions" action={<Pill>Max output · 64</Pill>}>
          <div className="space-y-5 p-5">
            <label className="block space-y-2">
              <span className="text-xs text-muted">Model</span>
              <select
                className="field"
                value={state.model}
                onChange={(e) => state.chooseModel(e.target.value)}
                disabled={!state.connected || state.busy}
              >
                <option value="">{state.connected ? 'Select a model' : 'Connect first'}</option>
                {state.catalog?.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id}
                    {m.free ? '' : ' (paid)'}
                  </option>
                ))}
                {state.catalog?.routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} (route)
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-2">
              <span className="text-xs text-muted">Prompt</span>
              <textarea
                rows={7}
                maxLength={16000}
                className="field resize-y leading-6"
                value={state.prompt}
                onChange={(e) => state.changePrompt(e.target.value)}
                disabled={state.busy}
              />
            </label>
            <label className="flex items-start gap-3 rounded-md border border-line bg-base p-3 text-xs leading-relaxed text-muted">
              <input
                className="mt-0.5 size-4 shrink-0"
                type="checkbox"
                checked={state.consent}
                onChange={(e) => state.setConsent(e.target.checked)}
                disabled={!state.connected || state.busy}
              />
              <span>
                I authorize this request, its provider cost, and data transfer. Only one request will be
                submitted.
              </span>
            </label>
            <Button
              className="w-full"
              primary
              icon="playground"
              disabled={
                !state.connected || !state.model || !state.prompt.trim() || !state.consent || state.busy
              }
              onClick={() => void state.benchmark()}
            >
              {state.busy ? 'Running request…' : 'Run inference'}
            </Button>
          </div>
        </Panel>
        <Panel
          title="Response"
          description="Measured result of the latest request"
          action={latest && <RunStatus run={latest} />}
        >
          {latest ? (
            <div className="space-y-5 p-5" aria-live="polite">
              <dl className="grid grid-cols-2 gap-5">
                <Detail label="Duration">{duration(latest.duration)}</Detail>
                <Detail label="HTTP status">{latest.status ?? '—'}</Detail>
                <Detail label="Model">{latest.resolvedModel ?? latest.request.model}</Detail>
                <Detail label="Compatibility">{latest.compatibility ?? '—'}</Detail>
              </dl>
              <pre className="min-h-32 max-h-96 overflow-auto rounded-md border border-line bg-base p-4 font-mono text-xs leading-6">
                {latest.phase === 'running'
                  ? 'Waiting for provider response…'
                  : (latest.error ?? latest.answer)}
              </pre>
              <div className="flex flex-wrap gap-2">
                <Button icon="external" onClick={() => inspect({ kind: 'run', id: latest.id })}>
                  Inspect request
                </Button>
                {latest.answer !== undefined && <CopyButton value={latest.answer} />}
              </div>
            </div>
          ) : (
            <Empty
              icon="terminal"
              title="Waiting for a request"
              text="Choose a model, enter a prompt and explicitly authorize an inference to see its response here."
            />
          )}
        </Panel>
      </div>
      <Activity state={state} inspect={inspect} />
    </div>
  );
}
export function Configuration({ state }: { state: ConsoleState }) {
  return (
    <div className="space-y-5">
      <Panel
        title="Configuration draft"
        description="Redacted configuration. Validate locally before exporting."
        action={<Pill>{state.validated ? 'Validated' : 'Draft'}</Pill>}
      >
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xs text-muted">gateway.json</span>
            <div className="flex flex-wrap gap-2">
              <Button disabled={!state.connected} icon="refresh" onClick={state.loadDraft}>
                Load current
              </Button>
              <Button
                primary
                disabled={!state.connected || !state.draft.trim() || state.validating}
                icon="check"
                onClick={() => void state.validate()}
              >
                {state.validating ? 'Validating…' : 'Validate'}
              </Button>
              <Button disabled={!state.validated} icon="download" onClick={state.download}>
                Export JSON
              </Button>
            </div>
          </div>
          <textarea
            aria-label="Configuration JSON"
            rows={22}
            spellCheck={false}
            autoComplete="off"
            className="field resize-y font-mono text-xs leading-6"
            placeholder="Connect to load the current configuration…"
            value={state.draft}
            onChange={(e) => state.editDraft(e.target.value)}
            disabled={!state.connected}
          />
          <div
            className="flex items-start gap-3 rounded-md border border-line bg-base p-3 text-xs text-muted"
            role="status"
          >
            <Icon name={state.validated ? 'check' : 'info'} className="mt-0.5 size-4 shrink-0" />
            {state.validation}
          </div>
        </div>
      </Panel>
      <div className="flex items-start gap-3 text-xs leading-relaxed text-muted">
        <Icon name="info" className="mt-0.5 size-4 shrink-0" />
        <p>
          Validation does not contact providers or change the running gateway. Export the validated file,
          replace gateway.json locally and restart to apply changes. Secrets and state paths are excluded.
        </p>
      </div>
    </div>
  );
}
function RunInspector({ run, close }: { run: Run; close: () => void }) {
  return (
    <Inspector
      title={run.request.model}
      subtitle={'Request ' + run.id + ' · ' + new Date(run.startedAt).toLocaleString()}
      badge={<RunStatus run={run} />}
      close={close}
    >
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
        <Detail label="Duration">{duration(run.duration)}</Detail>
        <Detail label="HTTP status">{run.status ?? '—'}</Detail>
        <Detail label="Resolved model">{run.resolvedModel ?? '—'}</Detail>
        <Detail label="Compatibility">{run.compatibility ?? '—'}</Detail>
      </dl>
      <div className="space-y-3">
        <h3 className="text-xs font-medium text-muted">Request</h3>
        <CodeTabs request={run.request} />
      </div>
      <div className="space-y-3">
        <h3 className="text-xs font-medium text-muted">Response</h3>
        <pre className="rounded-lg border border-line bg-base p-4 font-mono text-xs leading-6">
          {run.phase === 'running' ? 'Pending' : (run.error ?? run.answer)}
        </pre>
      </div>
      <div className="space-y-3">
        <h3 className="text-xs font-medium text-muted">Reported usage</h3>
        <pre className="rounded-lg border border-line bg-base p-4 font-mono text-xs leading-6">
          {JSON.stringify(run.usage ?? 'Unavailable', null, 2)}
        </pre>
      </div>
    </Inspector>
  );
}
function ModelInspector({
  model,
  close,
  tryModel,
}: {
  model: Catalog['models'][number];
  close: () => void;
  tryModel: (id: string) => void;
}) {
  return (
    <Inspector
      title={model.id}
      subtitle="Configured model"
      badge={<Pill>{model.localInference ? 'Local' : 'Cloud / relay'}</Pill>}
      close={close}
    >
      <dl className="grid grid-cols-2 gap-5">
        <Detail label="Provider">{model.provider}</Detail>
        <Detail label="Adapter">{model.type}</Detail>
        <Detail label="Cost policy">{model.free ? 'Zero-cost configured' : 'Paid'}</Detail>
        <Detail label="Model ID">{model.id}</Detail>
      </dl>
      <div className="space-y-3">
        <h3 className="text-xs font-medium text-muted">Declared capabilities</h3>
        <pre className="rounded-lg border border-line bg-base p-4 font-mono text-xs leading-6">
          {JSON.stringify(model.capabilities, null, 2)}
        </pre>
      </div>
      <div className="flex gap-2">
        <Button primary icon="playground" onClick={() => tryModel(model.id)}>
          Try in playground
        </Button>
        <CopyButton value={model.id} label="Copy model ID" />
      </div>
    </Inspector>
  );
}
export function SelectionInspector({
  selection,
  state,
  close,
  tryModel,
}: {
  selection: Selection;
  state: ConsoleState;
  close: () => void;
  tryModel: (id: string) => void;
}) {
  if (selection.kind === 'run') {
    const run = state.runs.find((r) => r.id === selection.id);
    return run ? <RunInspector run={run} close={close} /> : null;
  }
  if (selection.kind === 'model') {
    const model = state.catalog?.models.find((m) => m.id === selection.id);
    return model ? <ModelInspector model={model} close={close} tryModel={tryModel} /> : null;
  }
  const provider = state.metrics?.providers.find((p) => p.id === selection.id);
  if (!provider) return null;
  const providerModels = state.catalog?.models.filter((m) => m.provider === provider.id) ?? [];
  return (
    <Inspector
      title={provider.id}
      subtitle="Provider snapshot"
      badge={<Pill>{provider.free ? 'Zero-cost' : 'Paid'}</Pill>}
      close={close}
    >
      <dl className="grid grid-cols-2 gap-5">
        <Detail label="Attempts">{integer(provider.attempts)}</Detail>
        <Detail label="Success / failures">
          {integer(provider.success)} / {integer(provider.failures)}
        </Detail>
        <Detail label="Daily attempts">{integer(provider.daily)}</Detail>
        <Detail label="Minute attempts">{provider.minuteCount ?? '—'}</Detail>
        <Detail label="Average latency">{average(provider)}</Detail>
        <Detail label="Last HTTP status">{provider.lastStatus ?? '—'}</Detail>
        <Detail label="Input tokens">{integer(provider.promptTokens)}</Detail>
        <Detail label="Output tokens">{integer(provider.completionTokens)}</Detail>
        <Detail label="Cooldown until">
          {provider.cooldownUntil > (state.updated ?? Date.now())
            ? new Date(provider.cooldownUntil).toLocaleString()
            : 'None at snapshot'}
        </Detail>
        <Detail label="Models">{providerModels.length}</Detail>
      </dl>
      <div className="space-y-3">
        <h3 className="text-xs font-medium text-muted">Configured models</h3>
        <div className="divide-y divide-line rounded-lg border border-line">
          {providerModels.length ? (
            providerModels.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3 p-3">
                <span className="min-w-0 break-all font-mono text-xs">{m.id}</span>
                <Button icon="playground" onClick={() => tryModel(m.id)}>
                  Try
                </Button>
              </div>
            ))
          ) : (
            <p className="p-4 text-xs text-muted">No configured models.</p>
          )}
        </div>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        These are local ledger measurements, not provider health checks or remaining credit estimates.
      </p>
    </Inspector>
  );
}
