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

## Run Hook tests

Place tests under
`.claude/hooks/agent-hook-kit/tests/*.hook.test.mts`, then run the CLI without
adding a package script:

```sh
pnpm exec agent-hook-kit test
npx agent-hook-kit test
yarn exec agent-hook-kit test
```
