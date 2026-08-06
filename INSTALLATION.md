# Installation

[English](./INSTALLATION.md) | [日本語](./INSTALLATION.ja.md)

## Requirements

- Node.js `22.18.0` or later
- Claude Code or Codex CLI

Agent Hook Kit does not require a specific package manager.

## Install the package

Install Agent Hook Kit as an exact development dependency of each consuming
project.

```sh
# pnpm
pnpm add -D --save-exact agent-hook-kit@alpha

# npm
npm install -D --save-exact agent-hook-kit@alpha

# Yarn
yarn add -D --exact agent-hook-kit@alpha
```

Do not install the package globally or copy the framework into the project.
Each project should record its selected version in its package manifest and
lockfile.

## Install for user-level Hooks

Hooks shared by every project should use a dedicated user configuration
directory instead of a consuming project. Do not use `npm install -g`.

```text
~/.config/agent-hook-kit/
├── package.json
├── package-lock.json
├── agent-hooks.config.mts
├── functions/
├── tests/
└── logs/
```

Create `~/.config/agent-hook-kit/package.json` with an exact version:

```json
{
  "private": true,
  "type": "module",
  "dependencies": {
    "agent-hook-kit": "0.1.0-alpha.1"
  }
}
```

Install it in that directory:

```sh
npm install --prefix "$HOME/.config/agent-hook-kit"
```

Use the same `agent-hooks.config.mts` and `functions/` layout as a
project-local installation. Add the following command to each required event
in `~/.claude/settings.json` and `~/.codex/hooks.json`, respectively:

```text
# Claude Code
node "$HOME/.config/agent-hook-kit/node_modules/agent-hook-kit/dist/cli.js" run --runtime claude --config "$HOME/.config/agent-hook-kit/agent-hooks.config.mts" --error-log "$HOME/.config/agent-hook-kit/logs/errors.jsonl"

# Codex
node "$HOME/.config/agent-hook-kit/node_modules/agent-hook-kit/dist/cli.js" run --runtime codex --config "$HOME/.config/agent-hook-kit/agent-hooks.config.mts" --error-log "$HOME/.config/agent-hook-kit/logs/errors.jsonl"
```

Use the tool matchers and the event registration boundaries documented below.
Append the Agent Hook Kit entry to each event array without replacing existing
Hooks. To upgrade, update only this dedicated directory's package manifest and
lockfile.

## Add a Hook module

```text
.claude/
└── hooks/
    └── agent-hook-kit/
        ├── agent-hooks.config.mts
        ├── functions/
        │   └── protect-lockfile.hook.mts
        └── tests/
```

Create `.claude/hooks/agent-hook-kit/agent-hooks.config.mts`:

```ts
import { defineHooks, loadHookModules } from "agent-hook-kit";

const modules = await loadHookModules(
  new URL("./functions/", import.meta.url),
);

export default defineHooks({ modules });
```

Create a module under `functions/`, for example
`protect-lockfile.hook.mts`:

```ts
import { defineDetector, defineHookModule, deny } from "agent-hook-kit";

const protectLockfile = defineDetector({
  id: "example.protect-lockfile",
  intent: "enforce",
  on: "tool.before",

  detect({ event }) {
    if (event.data.tool.kind !== "file.mutation") return;
    const lockfile = event.data.tool.changes.find(
      ({ path }) => path === "package-lock.json",
    );
    if (lockfile !== undefined) {
      return deny("Use the project's package manager to update the lockfile.");
    }
  },
});

export default defineHookModule({ detectors: [protectLockfile] });
```

## Configure Claude Code

Merge the required events into the existing `.claude/settings.json`. This
example registers `PreToolUse`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash|Edit|Write|MultiEdit|NotebookEdit",
        "hooks": [
          {
            "type": "command",
            "command": "node",
            "args": [
              "${CLAUDE_PROJECT_DIR}/node_modules/agent-hook-kit/dist/cli.js",
              "run",
              "--runtime",
              "claude",
              "--config",
              "${CLAUDE_PROJECT_DIR}/.claude/hooks/agent-hook-kit/agent-hooks.config.mts",
              "--error-log",
              "${CLAUDE_PROJECT_DIR}/.claude/hooks/agent-hook-kit/logs/errors.jsonl"
            ],
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

## Configure Codex

Merge the corresponding events into the existing `.codex/hooks.json`. The
same project Hook configuration and modules are reused:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash|apply_patch",
        "hooks": [
          {
            "type": "command",
            "command": "node node_modules/agent-hook-kit/dist/cli.js run --runtime codex --config .claude/hooks/agent-hook-kit/agent-hooks.config.mts --error-log .claude/hooks/agent-hook-kit/logs/errors.jsonl",
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

Runtime matchers differ, but the Hook modules under `functions/` remain shared.

## Register supported events

Agent Hook Kit automatically loads `*.hook.ts`, `*.hook.mts`, and their
JavaScript equivalents under `functions/` in filename order. Each Detector and
ContextProvider declares its event with `on`. After a runtime event is decoded,
Agent Hook Kit runs only definitions whose `on` value matches the shared event.

```ts
const detector = defineDetector({
  id: "example.detector",
  on: "tool.before",
  // ...
});
```

Adding a Hook Module therefore does not require another runtime configuration
change. The following events can be connected to Agent Hook Kit before a
matching Module is added:

| Native event | Claude Code | Codex | Without a matching definition |
|---|---:|---:|---|
| `PreToolUse` | Supported | Supported | Empty response |
| `PostToolUse` | Supported | Supported | Empty response |
| `UserPromptSubmit` | Supported | Supported | Empty response |
| `SessionStart` | Supported | Supported | Empty response |
| `Stop` | Supported | Supported | Empty response |
| `WorktreeRemove` | Supported | Not supported | Empty response |
| `WorktreeCreate` | Supported | Not supported | Do not register yet |

`WorktreeCreate` is the exception. Its response must contain a worktree path,
so register it only after adding a Detector that returns `setWorktreePath()`.

Autoloading imports every Hook Module before filtering definitions by `on`.
Keep Module top-level code free of side effects.

## Configure tool matchers

For `PreToolUse` and `PostToolUse`, match only tools that the current adapters
can decode:

```text
Claude Code: Bash|Edit|Write|MultiEdit|NotebookEdit
Codex:       Bash|apply_patch
```

The matcher is an input boundary, not only a performance filter. Passing an
unsupported tool payload to Agent Hook Kit produces an Adapter error and may
deny the tool when a matching enforcement Detector uses fail-closed behavior.

Hook Modules can further narrow the shared event by tool kind or content:

```ts
detect({ event }) {
  if (event.data.tool.kind !== "file.mutation") return;
  // Apply the project rule.
}
```

Runtime matchers define the supported native tool boundary. Hook Modules decide
which decoded events require project-specific processing.

## Run Hook tests

Place tests under
`.claude/hooks/agent-hook-kit/tests/*.hook.test.mts`, then run the CLI without
adding a package script:

```sh
pnpm exec agent-hook-kit test
npx agent-hook-kit test
yarn exec agent-hook-kit test
```
