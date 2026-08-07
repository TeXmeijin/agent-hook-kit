# Agent Hook Kit

[English](./README.md) | [日本語](./README.ja.md)

Agent Hook Kit is a TypeScript framework for writing one Hook program that can
run in Claude Code and Codex CLI.

It converts each runtime's JSON payload into a shared event, runs typed
detectors or context providers, and converts the result back into the native
response expected by that runtime.

```text
Claude Code / Codex
        ↓ native Hook JSON
Runtime Adapter
        ↓ typed shared event
Detector / ContextProvider
        ↓ Hook effect
Runtime Adapter
        ↓ native Hook response
Claude Code / Codex
```

Implemented events:

- tool execution before and after
- user prompt submission
- session start
- agent stop
- worktree creation and removal (Claude Code native lifecycle)

Repository layout:

```text
src/adapters/   Runtime payload decoders and response encoders
src/model.ts    Shared events, runtime sources, and effects
src/kernel.ts   Hook evaluation
src/module-loader.ts  Project Hook Module autoloading
src/testkit/    Contract-test fixtures
examples/       Environment-independent examples
```

Project Hooks can be split into conflict-resistant modules. The root config
loads only files named `*.hook.ts` or their compiled JavaScript equivalents in
deterministic filename order.

```ts
import { defineHooks, loadHookModules } from "agent-hook-kit";

const modules = await loadHookModules(new URL("./functions/", import.meta.url));
export default defineHooks({ modules });
```

Use `.mts` / `.hook.mts` when the consuming project is not configured as an
ES module. Duplicate Hook IDs fail during config loading instead of running the
same rule twice.

Pass `--error-log <path>` to the CLI to keep payload-free adapter and startup
errors in a discoverable JSON Lines file.

Project Hook tests do not require package scripts. Put tests under
`.claude/hooks/<hook-directory>/tests/*.hook.test.ts` (or `.mts`) and run the
CLI with your package manager, for example:

```sh
pnpm exec agent-hook-kit test
```

The CLI finds the single test directory, loads test modules in filename order,
and returns a non-zero exit code when a contract fails. `--tests <path>` is
available only for non-standard or ambiguous layouts.

This package is published on npm as an alpha release.

- [Installation](./INSTALLATION.md)
- [Architecture](./ARCHITECTURE.md)
- [Runtime compatibility](./COMPATIBILITY.md)
- [Releasing](./RELEASING.md)
