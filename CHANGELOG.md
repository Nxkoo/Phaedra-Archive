# Changelog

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
