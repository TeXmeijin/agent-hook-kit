# Agent Hook Kit

[English](./README.md) | [日本語](./README.ja.md)

Agent Hook Kit lets you write a hook once in TypeScript and use it with both Claude Code and Codex CLI. It converts their different input and output formats so the hook logic can stay the same.

This package is currently an alpha release. See the [installation guide](./INSTALLATION.md) to get started.

## What you can build

For example, this hook prevents direct edits to `package-lock.json`:

```ts
import { defineDetector, defineHookModule, deny } from "agent-hook-kit";

const protectLockfile = defineDetector({
  id: "example.protect-lockfile",
  intent: "enforce",
  on: "tool.before",

  detect({ event }) {
    if (event.data.tool.kind !== "file.mutation") return;

    const editsLockfile = event.data.tool.changes.some(
      ({ path }) => path === "package-lock.json",
    );

    if (editsLockfile) {
      return deny("Use the package manager to update package-lock.json.");
    }
  },
});

export default defineHookModule({ detectors: [protectLockfile] });
```

Configure Claude Code and Codex CLI to call the same Agent Hook Kit config, and this module runs in both. You do not need separate implementations for their native hook formats.

You can use the same approach to:

- allow, warn about, or deny commands and file edits before they run
- inspect results after a tool call
- add instructions when the user submits a prompt
- run logic when a session starts or an agent stops

## How it works

Claude Code and Codex CLI use different formats when they call hooks and read their results. Agent Hook Kit converts those formats and calls your shared TypeScript code.

```text
Claude Code ─┐
             ├─→ Agent Hook Kit ─→ Shared hooks ─→ Result for each CLI
Codex CLI ───┘
```

Each hook selects when it runs with the `on` property:

| When | `on` value | Supported runtimes |
|---|---|---|
| Before a tool call | `tool.before` | Claude Code / Codex CLI |
| After a tool call | `tool.after` | Claude Code / Codex CLI |
| When the user submits a prompt | `user.prompt.submit` | Claude Code / Codex CLI |
| When a session starts | `session.start` | Claude Code / Codex CLI |
| When the agent stops | `agent.stop` | Claude Code / Codex CLI |
| When a worktree is created or removed | `worktree.create` / `worktree.remove` | Claude Code only |

See [runtime compatibility](./COMPATIBILITY.md) for runtime-specific differences and verified versions.

## Adding more hooks

Put each hook in its own `*.hook.ts` or `*.hook.mts` file. The included loader reads these files in filename order, so adding a hook does not require editing a central registry. This also reduces Git conflicts when several people add hooks at the same time.

The included testkit can test project hooks without adding a test command to the project's `package.json`:

```sh
npx agent-hook-kit test
```

See the [installation guide](./INSTALLATION.md) for the directory layout, Claude Code and Codex CLI configuration, and a test example.

## Documentation

- [Installation](./INSTALLATION.md)
- [Architecture](./ARCHITECTURE.md)
- [Runtime compatibility](./COMPATIBILITY.md)
- [Releasing](./RELEASING.md)
