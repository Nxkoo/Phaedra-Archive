import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  api,
  metricsSchema,
  catalogSchema,
  configViewSchema,
  validatedSchema,
  resultSchema,
  type Metrics,
  type Catalog,
  type ConfigView,
} from './api.ts';
import './styles.css';

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Request failed');
const number = (n: number) => n.toLocaleString();
function App() {
  const [key, setKey] = useState(''),
    [status, setStatus] = useState('Disconnected');
  const [metrics, setMetrics] = useState<Metrics | null>(null),
    [catalog, setCatalog] = useState<Catalog | null>(null);
  const [config, setConfig] = useState<ConfigView | null>(null);
  const [draft, setDraft] = useState(''),
    [validated, setValidated] = useState<ConfigView | null>(null),
    [validation, setValidation] = useState('No validated draft.');
  const [model, setModel] = useState(''),
    [prompt, setPrompt] = useState('Reply with OK.'),
    [consent, setConsent] = useState(false);
  const [result, setResult] = useState('No benchmark executed.'),
    [busy, setBusy] = useState(false),
    [connecting, setConnecting] = useState(false);
  const session = useRef<{ key: string; controller: AbortController } | null>(null);
  const draftVersion = useRef(0);
  function disconnect() {
    session.current?.controller.abort();
    session.current = null;
    draftVersion.current++;
    setKey('');
    setStatus('Disconnected');
    setMetrics(null);
    setCatalog(null);
    setConfig(null);
    setDraft('');
    setValidated(null);
    setValidation('No validated draft.');
    setModel('');
    setConsent(false);
    setResult('No benchmark executed.');
    setBusy(false);
    setConnecting(false);
  }
  async function refresh() {
    if (!key) return;
    session.current?.controller.abort();
    const current = { key, controller: new AbortController() };
    session.current = current;
    setConnecting(true);
    setStatus('Connecting…');
    setValidated(null);
    setConsent(false);
    setMetrics(null);
    setCatalog(null);
    setConfig(null);
    setModel('');
    setBusy(false);
    setResult('No benchmark executed.');
    setDraft('');
    setValidation('No validated draft.');
    try {
      const signal = current.controller.signal;
      const [m, c, conf] = await Promise.all([
        api(key, '/gateway/metrics', metricsSchema, undefined, signal),
        api(key, '/gateway/catalog', catalogSchema, undefined, signal),
        api(key, '/gateway/config', configViewSchema, undefined, signal),
      ]);
      if (session.current !== current) return;
      setMetrics(m.data);
      setCatalog(c.data);
      setConfig(conf.data);
      setStatus('Connected · ' + new Date().toLocaleTimeString());
    } catch (e) {
      if (session.current === current) {
        disconnect();
        setStatus(errorText(e));
      }
    } finally {
      if (session.current === current) setConnecting(false);
    }
  }
  async function validate() {
    const current = session.current;
    if (!current || !config) return;
    const version = ++draftVersion.current;
    setValidated(null);
    setValidation('Validating…');
    try {
      const r = await api(
        current.key,
        '/gateway/config/validate',
        validatedSchema,
        JSON.parse(draft),
        current.controller.signal,
      );
      if (session.current !== current || draftVersion.current !== version) return;
      setValidated(r.data.config);
      setValidation('Valid draft · ' + r.data.models.length + ' IDs · export and restart to apply');
    } catch (e) {
      if (session.current === current && draftVersion.current === version) setValidation(errorText(e));
    }
  }
  function download() {
    if (!validated) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(validated, null, 2) + '\n'], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gateway.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function benchmark() {
    const current = session.current;
    if (!current || !config || !consent || !model || busy) return;
    const start = performance.now();
    setConsent(false);
    setBusy(true);
    setResult('Running one inference…');
    try {
      const r = await api(
        current.key,
        '/v1/chat/completions',
        resultSchema,
        { model, messages: [{ role: 'user', content: prompt }], max_tokens: 64, stream: false },
        current.controller.signal,
      );
      if (session.current !== current) return;
      setResult(
        JSON.stringify(
          {
            model: r.headers.get('x-gateway-model') ?? model,
            latencyMs: Math.round(performance.now() - start),
            usage: r.data.usage ?? 'unavailable',
            compatibility: r.headers.get('x-gateway-compatibility') ?? 'native',
            answer: r.data.choices[0]?.message.content ?? 'No text response',
          },
          null,
          2,
        ),
      );
      const [m, c] = await Promise.all([
        api(current.key, '/gateway/metrics', metricsSchema, undefined, current.controller.signal),
        api(current.key, '/gateway/catalog', catalogSchema, undefined, current.controller.signal),
      ]);
      if (session.current === current) {
        setMetrics(m.data);
        setCatalog(c.data);
      }
    } catch (e) {
      if (session.current === current) setResult(errorText(e));
    } finally {
      if (session.current === current) setBusy(false);
    }
  }
  const sum = (k: 'attempts' | 'success' | 'promptTokens' | 'completionTokens') =>
    metrics?.providers.reduce((a, p) => a + p[k], 0) ?? 0;
  const connected = config !== null;
  const cards = [
    ['Requests', metrics ? number(sum('attempts')) : '—'],
    ['Successful', metrics ? number(sum('success')) : '—'],
    ['Active / queued', metrics ? metrics.scheduler.active + ' / ' + metrics.scheduler.queued : '—'],
    ['Measured tokens', metrics ? number(sum('promptTokens') + sum('completionTokens')) : '—'],
    ['Configured models', catalog ? number(catalog.models.length) : '—'],
  ];
  return (
    <main>
      <header>
        <div>
          <div className="tag">Observatory / inference</div>
          <h1>
            phaedra<span className="brand-dot">.</span>
          </h1>
          <p>Intelligence, connected.</p>
        </div>
        <div>
          <div className="tag">Runtime connection</div>
          <p className="status" role="status">
            {status}
          </p>
        </div>
      </header>
      <section className="panel stack" aria-labelledby="auth-heading">
        <h2 id="auth-heading">Local authentication</h2>
        <div className="row">
          <label htmlFor="key">Gateway token</label>
          <input
            id="key"
            type="password"
            autoComplete="off"
            placeholder="PHAEDRA_TOKEN"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void refresh();
            }}
          />
          <button type="button" disabled={!key || connecting} onClick={() => void refresh()}>
            {connecting ? 'Connecting…' : 'Connect / refresh'}
          </button>
          <button type="button" className="secondary" onClick={disconnect}>
            Disconnect
          </button>
        </div>
        <small>The token stays in page memory. No background inference or browser storage.</small>
      </section>
      <div className="cards" aria-label="Gateway metrics">
        {cards.map(([label, value]) => (
          <div className="metric" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <section className="panel stack">
        <div>
          <div className="tag">01 / runtime</div>
          <h2>Providers and consumption</h2>
          <p>
            {metrics
              ? 'Concurrency ' +
                metrics.scheduler.active +
                '/' +
                metrics.scheduler.maxConcurrent +
                ' · queue ' +
                metrics.scheduler.queued +
                '/' +
                metrics.scheduler.maxQueue +
                (metrics.metricsWriteFailed ? ' · WARNING: metrics persistence failed' : '')
              : 'Connect to load actual counters.'}
          </p>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  'Provider',
                  'Cost policy',
                  'Attempts',
                  'OK',
                  'Errors',
                  'Today',
                  'Minute',
                  'Mean latency',
                  'Last HTTP',
                  'Cooldown',
                ].map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {metrics?.providers.map((p) => (
                <tr key={p.id}>
                  <td>{p.id}</td>
                  <td>{p.free ? 'zero-cost configured' : 'paid'}</td>
                  <td>{p.attempts}</td>
                  <td>{p.success}</td>
                  <td>{p.failures}</td>
                  <td>{p.daily}</td>
                  <td>{p.minuteCount ?? 0}</td>
                  <td>{p.attempts ? Math.round(p.totalLatencyMs / p.attempts) + ' ms' : '—'}</td>
                  <td>{p.lastStatus ?? '—'}</td>
                  <td>
                    {p.cooldownUntil > Date.now() ? new Date(p.cooldownUntil).toLocaleTimeString() : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>
          Local counters only. Provider prices, remaining credits and token usage are not guessed.
        </small>
      </section>
      <div className="split">
        <section className="panel stack">
          <div>
            <div className="tag">02 / models</div>
            <h2>Catalog and routes</h2>
            <p>Exact IDs and virtual policy candidates.</p>
          </div>
          <pre>
            {catalog
              ? catalog.models
                  .map(
                    (m) =>
                      m.id +
                      ' · ' +
                      (m.localInference ? 'local' : 'cloud/relay') +
                      ' · ' +
                      (m.free ? 'free configured' : 'paid'),
                  )
                  .join('\n') || 'No models'
              : 'Not connected'}
          </pre>
          <pre>
            {catalog
              ? catalog.routes.map((r) => r.id + ' → ' + r.candidates.join(' → ')).join('\n') ||
                'No virtual routes'
              : 'Not connected'}
          </pre>
        </section>
        <section className="panel stack">
          <div>
            <div className="tag">03 / benchmark</div>
            <h2>Run an inference</h2>
            <p>One explicit request. No automated billing or quality claims.</p>
          </div>
          <label htmlFor="model">Model</label>
          <select
            id="model"
            value={model}
            onChange={(e) => {
              setModel(e.target.value);
              setConsent(false);
            }}
          >
            <option value="">{connected ? 'Choose explicitly' : 'Connect first'}</option>
            {catalog?.models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id + (m.free ? '' : ' (paid)')}
              </option>
            ))}
            {catalog?.routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id} (policy)
              </option>
            ))}
          </select>
          <label htmlFor="prompt">Prompt</label>
          <textarea
            id="prompt"
            rows={3}
            maxLength={16000}
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              setConsent(false);
            }}
          />
          <label className="row">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> I
            authorize this request and its provider cost / data transfer.
          </label>
          <button
            type="button"
            disabled={!connected || !consent || !model || busy}
            onClick={() => void benchmark()}
          >
            {busy ? 'Running…' : 'Run benchmark'}
          </button>
          <pre aria-live="polite">{result}</pre>
        </section>
      </div>
      <section className="panel stack">
        <div>
          <div className="tag">04 / configuration</div>
          <h2>Validate a configuration draft</h2>
          <p>
            Review or edit the active safe configuration, validate without network calls, then export.
            Applying a draft requires replacing gateway.json locally and restarting.
          </p>
        </div>
        <label htmlFor="draft">Configuration JSON</label>
        <textarea
          id="draft"
          rows={15}
          spellCheck={false}
          autoComplete="off"
          value={draft}
          onChange={(e) => {
            draftVersion.current++;
            setDraft(e.target.value);
            setValidated(null);
            setValidation('Draft changed; validate again.');
          }}
          placeholder="Connect and load configuration."
        />
        <div className="row">
          <button
            type="button"
            className="secondary"
            disabled={!connected}
            onClick={() => {
              draftVersion.current++;
              setDraft(JSON.stringify(config, null, 2));
              setValidated(null);
              setValidation('Draft loaded. Validate before exporting.');
            }}
          >
            Load current
          </button>
          <button type="button" disabled={!connected} onClick={() => void validate()}>
            Validate draft
          </button>
          <button type="button" className="secondary" disabled={!validated} onClick={download}>
            Export gateway.json
          </button>
        </div>
        <pre aria-live="polite">{validation}</pre>
        <small>
          Secrets and state file paths are excluded. Only environment-variable names may appear. Draft
          validation does not change the running gateway or contact providers.
        </small>
      </section>
      <p className="foot">
        Local-first · no server-side tool execution · no automatic paid fallback · provider compatibility
        depends on declared capabilities.
      </p>
    </main>
  );
}
const root = document.getElementById('root');
if (!root) throw Error('Missing dashboard root');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
