# @dsw starter

A Vite + React app set up the way an app team should start on the @dsw
design system:

- `@dsw/ui` components and `@dsw/tokens` themes, compiled by StyleX's Vite plugin
- `ThemeProvider` putting the brand × mode theme on `<html>`, with a brand and dark-mode switcher
- ESLint with `@dsw/eslint-plugin`'s `recommended` rules
- Agent instructions: `AGENTS.md` for any coding agent, and a `CLAUDE.md` that imports it and enables the `dsw` Claude Code plugin (MCP server and skills)
- A Playwright smoke test: styles load, themes apply, axe passes in all 6 themes

## Start

The `@dsw` packages aren't on a registry, so they're built from a clone of
the design-system repo and vendored into the app. From that clone (Node 24,
pnpm):

```bash
pnpm install
pnpm create-app ../my-app
cd ../my-app && pnpm dev
```

`create-app` copies this folder, packs every `@dsw` package into
`vendor/dsw`, points the dependencies and `pnpm-workspace.yaml` overrides
at those tarballs, and installs. Commit `vendor/dsw` with your app. To
update it, run `pnpm pack-dsw ../my-app/vendor/dsw` in the clone.

Before a pull request:

```bash
pnpm typecheck && pnpm lint && pnpm smoke
```

`pnpm exec playwright install chromium` once, for the smoke test.

## In the design-system repo

This folder is a workspace package, so it's typechecked and linted with
everything else. `pnpm test:consumer` creates an app from it exactly as `pnpm create-app`
does, outside the workspace, and runs its checks,
the MCP server, the codemod and the lint rules: the proof that an app team
can actually use a release.
