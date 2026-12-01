# opencode-commandcode-plugin

Command Code provider, account dashboard, quota tracking, and model table for [OpenCode](https://opencode.ai).

> Status: scaffold. The package builds and loads, but does not register the provider or show quota data yet. The confirmed design lives in [`docs/design.md`](docs/design.md).

## Planned capabilities

- Register the `commandcode` provider and its models with OpenCode.
- Manage one or more Command Code accounts; credentials stay in OpenCode's credential store.
- Desktop side Panel with quota cards and a sortable model table (Intelligence, Coding, context, pricing, monthly allowance).
- Compact TUI status.
- API-key entry and browser sign-in.
- Visible-only quota refresh (120 s default) and cached model metadata.

## Development

Requires Node.js 22 or newer.

```sh
npm install
npm run check      # typecheck + test + build
npm run typecheck
npm test
npm run build
```

The GUI builds to `dist/gui-experimental.cjs`; the server, RPC, and TUI entries are TypeScript source exported from `package.json`.

## License

MIT
