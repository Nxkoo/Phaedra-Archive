# Phaedra

> Early access. Intended for trusted local machines; API compatibility and provider availability vary.

[![CI](https://github.com/Nxkoo/Phaedra/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Nxkoo/Phaedra/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Bun](https://img.shields.io/badge/runtime-Bun-black)](https://bun.com)

Local-first inference gateway for local and remote models. OpenAI- and Anthropic-compatible APIs, model routing, SQLite usage limits, and a web console.

Created and maintained by [Nxkoo](https://github.com/Nxkoo).

```text
Applications / Agents / SDKs
           |
      OpenAI / Anthropic
           |
        Phaedra
  Routing · Limits · Metrics
           |
    Provider adapters
       /       \
 Local models   Authorized cloud models
```

![Phaedra console overview](docs/screenshots/overview.jpg)

<details>
<summary>Console screenshots</summary>

**Providers**

![Providers](docs/screenshots/providers.jpg)

**Models**

![Models and virtual routes](docs/screenshots/models.jpg)

**Playground**

![Request and response](docs/screenshots/playground.jpg)

**Configuration**

![Configuration editor](docs/screenshots/configuration.jpg)

</details>

Screenshots captured from the running console with a synthetic local provider.

## Features

- OpenAI-compatible chat completions and model listing; Anthropic-compatible messages.
- Configurable providers, explicit model allowlists, and free-only virtual routes.
- Persistent SQLite usage counters, request limits, bounded concurrency, and cooldowns.
- Streaming and client-side function calls for compatible providers.
- Web console with provider metrics, model catalog, playground, and configuration export.
- Optional managed OpenCode V2 text adapter.
- A standalone Phaedra executable for Windows, Linux, and macOS.

## Quick start

Install [Bun](https://bun.com/docs/installation) 1.4.5 or later. Clone the repository:

```sh
git clone https://github.com/Nxkoo/Phaedra.git
cd Phaedra
bun run setup
bun run up
```

Choose an inference provider during setup, enter its exact upstream model ID, and confirm its access and cost classification. Setup installs locked dependencies, builds the console, and saves local configuration and credentials. Existing valid configuration and usage state are preserved.

Start your selected upstream server separately when required. OpenCode is optional: if you select its preset, install OpenCode V2 and configure your account first; the managed launcher will start its authenticated local server.

Open **http://127.0.0.1:8787/** and connect with the saved gateway token. Retrieve it in another terminal:

```sh
bun run --silent token
```

On Windows PowerShell, copy it to the clipboard instead:

```powershell
bun run --silent token | Set-Clipboard
```

To select a different provider or model, stop Phaedra and run `bun run reconfigure`. Confirm the replacement to save a new configuration. The old file is backed up under `state/config-backups/`; credentials and the usage ledger are retained.

Run `bun run up` for later sessions. Ctrl+C stops Phaedra and any OpenCode process it started.

## Console

The interface separates overview metrics, providers, models, a request playground, and configuration. Inspect a provider or model by selecting its name. Playground requests expose measured HTTP status, duration, reported usage, and reproducible cURL, Python, and TypeScript snippets.

Only the current browser session's latest 20 playground requests are retained in memory. Provider metrics are explicit snapshots, not a live request log or a health probe. Configuration validation is non-mutating; apply exported JSON locally and restart the gateway.

The console is built with React, Vite, and Tailwind CSS. All production assets are served locally without external fonts, scripts, or styles.

## Use the API

Base URL: `http://127.0.0.1:8787/v1`. Authenticate with a bearer token or the `x-api-key` header. Discover the exact configured model ID before requesting inference.

```sh
curl http://127.0.0.1:8787/v1/models \
  -H "Authorization: Bearer YOUR_PHAEDRA_TOKEN"
```

For example, using the OpenAI JavaScript SDK with an already configured model:

```ts
import OpenAI from 'openai';

const client = new OpenAI({
  baseURL: 'http://127.0.0.1:8787/v1',
  apiKey: process.env.PHAEDRA_TOKEN,
});

const result = await client.chat.completions.create({
  model: 'lmstudio/your-model',
  messages: [{ role: 'user', content: 'Hello!' }],
});

console.log(result.choices[0].message.content);
```

The SDK is installed in your client application, not required by Phaedra. Substitute your actual model ID and set the token in that application's environment.

| Endpoint | Method | Purpose |
| --- | --- | --- |
| /health | GET | Local liveness |
| /docs | GET | Interactive API reference (Scalar) |
| /openapi.json | GET | OpenAPI 3.1 document |
| /v1/models | GET | Configured model IDs |
| /v1/chat/completions | POST | OpenAI-compatible inference |
| /v1/messages | POST | Anthropic-compatible inference |
| /gateway/catalog | GET | Model catalog and routing policies |
| /gateway/metrics | GET | Runtime and usage counters |
| /gateway/config | GET | Redacted configuration |
| /gateway/config/validate | POST | Validate a configuration draft |

See the [API reference](docs/API.md) for supported fields, streaming, and errors. With the gateway running, open `http://127.0.0.1:8787/docs` to browse and try every endpoint: open an endpoint, click **Test Request** and paste the token in **Bearer Token**.

## CLI

The same `phaedra` command ships in portable builds and runs from source as `bun run cli <command>` (or `phaedra` after `bun link`).

| Command | Purpose |
| --- | --- |
| `phaedra serve [--port <n>]` | Start the gateway (default when no command is given) |
| `phaedra up` | Start the gateway and any managed OpenCode server |
| `phaedra status [--json]` | Show whether the gateway is running, its URL, PID and uptime |
| `phaedra stop [--force]` | Stop the running gateway gracefully |
| `phaedra init [--reconfigure]` | Create or replace the configuration interactively |
| `phaedra doctor [--json]` | Check provider reachability and configured models |
| `phaedra config validate [file] [--json]` | Validate a configuration without starting |
| `phaedra token [show\|generate]` | Print the saved token, or generate a new one |
| `phaedra presets [--json]` | List provider presets |
| `phaedra preset <provider> <model>` | Print a provider entry for `gateway.json` |
| `phaedra openapi [--out <file>]` | Export the OpenAPI document |
| `phaedra --help`, `phaedra <command> --help` | Usage for every command |

Global options: `-c, --config <path>` (default `gateway.json` or `$PHAEDRA_CONFIG`) and `--no-color`. Exit codes: `0` success, `1` failure or failed check, `2` usage error; `status` returns `3` when the gateway is not running.

`serve` and `up` log one line per request to stderr. Use `--log-level debug|info|warn|error|silent`, `--log-format pretty|json` and `--log-file <path>` (JSON lines, rotated at 10 MB). Logs contain metadata only: never prompts, completions or tokens. Prometheus metrics are served at `/metrics` (token required).

## Development scripts

| Source command | Purpose |
| --- | --- |
| `bun run setup` | Install, build, and run `init` |
| `bun run reconfigure` | Install, build, and run `init --reconfigure` |
| `bun run up` | `phaedra up` |
| `bun run start` | `phaedra serve` |
| `bun run --silent token` | `phaedra token` |
| `bun run doctor` | `phaedra doctor` |
| `bun run openapi` | `phaedra openapi` |
| `bun run dev` | Watch the backend |
| `bun run dev:ui` | Run the Vite development server |
| `bun run format` | Format source and tests |
| `bun run check` | Type-check, lint, check formatting, and build |
| `bun run test` | Run automated tests |
| `bun run test:ui` | Run browser checks against local fixtures |
| `bun run package` | Build and verify a portable archive |

Portable builds include the `phaedra` executable (or `phaedra.exe` on Windows), dashboard assets, and example configuration. Run `phaedra init` once, then `phaedra up` or `phaedra serve`; see `phaedra --help` for every command. Source setup and managed launch require Bun. See [validation and releases](docs/VALIDATION.md).

## Documentation

| Guide | Description |
| --- | --- |
| [Configuration](docs/CONFIGURATION.md) | Settings, credentials, state, and routing |
| [Providers](docs/PROVIDERS.md) | Presets and custom compatible endpoints |
| [API](docs/API.md) | Request contracts and examples |
| [OpenCode](docs/OPENCODE.md) | Optional experimental adapter |
| [Architecture](docs/ARCHITECTURE.md) | Components and request lifecycle |
| [State and backups](docs/STATE.md) | Usage persistence and safe backups |
| [Validation](docs/VALIDATION.md) | Tests and portable distribution |
| [Security](SECURITY.md) | Access, credentials, and trust boundaries |
| [Changelog](CHANGELOG.md) | Version history |
| [Contributing](CONTRIBUTING.md) | Development and contribution guidelines |

## Compatibility

Phaedra implements compatible API subsets. Actual model capabilities, authorization, and prices depend on each provider. The OpenCode V2 text adapter is experimental and does not implement native streaming, tool calls, strict JSON Schema, or explicit reasoning effort.

Phaedra binds to loopback and is intended for a trusted local machine. Keep the ignored state directory and credentials private. Do not expose the service publicly. No function execution is performed on behalf of the client.

## License

[MIT](LICENSE) © 2026 [Nxkoo](https://github.com/Nxkoo).
