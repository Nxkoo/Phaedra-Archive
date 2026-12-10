# Changelog

## Unreleased

- API reference: OpenAPI 3.1 document at `/openapi.json` and a self-hosted, dark-themed Scalar API reference at `/docs` (offline, no CDN, telemetry and AI features off). Request schemas are generated from the validation schemas.
- HTTP layer split into Hono route modules (`/v1`, `/gateway`, pages) with a shared middleware chain; every response carries `x-request-id`.
- Unified `phaedra` CLI with per-command help, `--config`, `--json` output, colored tables and exit codes (0 ok, 1 failure, 2 usage).
- New commands: `init` (setup now works in portable builds), `up`, `config validate`, `openapi`, `version`.
- Observability: structured logs on stderr (`--log-level`, `--log-format pretty|json`, `--log-file` with rotation), one access-log line per request correlated by `x-request-id`, provider failure and failover events, and Prometheus metrics at `/metrics`. Logs record metadata only, never prompts, completions or tokens.
- Operations: `phaedra status` and `phaedra stop` (graceful drain through `POST /gateway/shutdown`, `--force` fallback). Starting a second gateway now names the running one (PID, URL) instead of a bare lock error; stale locks are reported with their path.
- `phaedra token` now resolves the token like the server does: `$PHAEDRA_TOKEN` first, then local credentials.
- Breaking: `phaedra token` now prints the saved token; use `phaedra token generate` for a new random one. `phaedra presets` prints a table; use `--json` for the previous output.

## 0.1.0-rc.1

Initial Phaedra release candidate.

- Local-first inference gateway with OpenAI-compatible and Anthropic-compatible APIs.
- Configurable provider presets, custom endpoints, and explicit model allowlists.
- Free-only virtual model routes, capability-aware selection, and opt-in cloud fallback.
- SQLite usage budgets, persisted cooldowns, concurrency limits, and request deadlines.
- Streaming and client-side tool calls for compatible providers.
- Interactive setup and reconfiguration with configuration backups, managed local launcher, and optional experimental OpenCode V2 adapter.
- A minimal dark console with provider and model inspection, request playground, configuration drafts, and session-local request details.
- Strict TypeScript, Bun, Hono, Zod, React, Vite, and Tailwind CSS.
- Native portable builds for Windows, Linux, and macOS with automated smoke tests.
