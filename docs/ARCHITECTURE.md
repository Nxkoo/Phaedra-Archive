# Architecture

Phaedra is a TypeScript application running on Bun. Hono handles HTTP routing, Zod validates configuration and protocol contracts, SQLite stores local usage state, and React, Vite, and Tailwind CSS build the browser console.

## Repository layout

```text
src/
  contracts.ts        Request and configuration schemas
  environment.ts      Runtime settings
  commands.ts         Shared CLI commands
  gateway.ts          HTTP routes and request coordination
  serve.ts            Runtime lifecycle and state locks
  providers.ts        Inference adapters
  catalog.ts          Provider presets and discovery
  runtime.ts          Routing, scheduling, and usage ledger
  protocol/           OpenAI and Anthropic compatibility
  local-credentials.ts
ui/                   React console and compiled Tailwind styles
scripts/              Setup, launcher, packaging
test/                 Unit and local HTTP integration tests
docs/                 User and developer documentation
release/              Release metadata and notes
```

## Request lifecycle

1. Validate the host, authentication token, request shape, and requested model.
2. Resolve the configured model or virtual route and filter incompatible candidates.
3. Acquire a scheduler lease within the request deadline.
4. Check provider authorization, credentials, usage budget, and cooldown.
5. Persist the attempt reservation before calling the provider.
6. Relay or translate the bounded upstream response, reporting only measured usage.
7. Update metrics and release the scheduler lease.

Free routes do not automatically fall back to paid providers. Remote inference requires explicit configuration. Streaming holds its scheduler lease until completion or cancellation. The state lock prevents concurrent gateway processes from writing the same ledger.

No application-specific dependencies are required. The generic OpenAI adapter accepts configurable compatible endpoints; the optional OpenCode adapter handles its distinct local-server protocol.

The console accesses authenticated management endpoints. The browser retains at most 20 explicit playground requests in memory; disconnecting clears the session. Inspectors display measured results and declared provider capabilities, not fabricated server traces. Configuration validation is offline and non-mutating. Benchmarks require explicit user consent; startup does not perform inference.

See [security](../SECURITY.md), [configuration](CONFIGURATION.md), and [validation](VALIDATION.md) for operational boundaries.
