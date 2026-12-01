# AGENTS.md

## Repository state

Scaffold on `main`; no commits yet. The package builds, typechecks, and has a smoke test.

- Remote: `origin` → `https://github.com/ferrycrescent/opencode-commandcode-plugin.git`
- Target host: OpenCode v2.2.5 (desktop + TUI)
- Design: `docs/design.md` (confirmed); vocabulary: `GLOSSARY.md`
- No formatter, linter, or CI workflow yet. Do not invent commands for them.

## Commands

```sh
npm install
npm run check       # typecheck + test + build
npm run typecheck   # tsc --noEmit
npm test            # vitest run
npm run build       # vite build → dist/gui-experimental.cjs
```

## Layout

- `src/server/` — server plugin: accounts, HTTP client, provider, storage, RPC, login.
- `src/gui/` — SolidJS desktop GUI, bundled by `@opencode/plugin/gui/vite`.
- `src/tui/` — OpenTUI entry.
- `src/rpc/` — shared `Rpc.define` contract.
- `src/shared/` — types, constants, plan/model helpers.
- `src/data/` — generated allowances and model fallback snapshots.
- `tests/` — Vitest, no live network.
- `scripts/` — build-time generators.

## Conventions

- ESM, TypeScript strict mode, `verbatimModuleSyntax`, no emitted server types.
- Build against the installed `@opencode/plugin` typings, not the docs site.
- Never write `opencode.json`; credentials go through the integration API, other settings through plugin storage.
- Never log credentials, `Authorization` headers, or full API response bodies.
- Keep user-facing strings in `src/gui/i18n` once i18n lands; Chinese is the default locale.
- Tests must not call the live Command Code API; use fixtures.
