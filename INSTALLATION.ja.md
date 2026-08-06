# インストール

[English](./INSTALLATION.md) | [日本語](./INSTALLATION.ja.md)

## 必要な環境

- Node.js `22.18.0`以上
- Claude CodeまたはCodex CLI

Agent Hook Kitは特定のpackage managerを必須としません。

## Packageを追加する

Agent Hook Kitを利用projectごとの開発用dependencyとして、versionを固定してinstallします。

```sh
# pnpm
pnpm add -D --save-exact agent-hook-kit@alpha

# npm
npm install -D --save-exact agent-hook-kit@alpha

# Yarn
yarn add -D --exact agent-hook-kit@alpha
```

グローバルinstallや、framework本体のproject内へのコピーは不要です。各projectで選択したversionをpackage manifestとlockfileへ記録してください。

## Hook Moduleを追加する

```text
.claude/
└── hooks/
    └── agent-hook-kit/
        ├── agent-hooks.config.mts
        ├── functions/
        │   └── protect-lockfile.hook.mts
        └── tests/
```

`.claude/hooks/agent-hook-kit/agent-hooks.config.mts`を作成します。

```ts
import { defineHooks, loadHookModules } from "agent-hook-kit";

const modules = await loadHookModules(
  new URL("./functions/", import.meta.url),
);

export default defineHooks({ modules });
```

`functions/`以下へ、例えば`protect-lockfile.hook.mts`を作成します。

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

## Claude Codeへ登録する

既存の`.claude/settings.json`を維持したまま、必要なeventを追加します。次は`PreToolUse`の設定例です。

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

## Codexへ登録する

既存の`.codex/hooks.json`を維持したまま、対応するeventを追加します。Hook configとModuleはClaude Codeと共通です。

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

Runtimeごとにmatcherは異なりますが、`functions/`以下のHook処理は共通です。

## Hook testを実行する

testを`.claude/hooks/agent-hook-kit/tests/*.hook.test.mts`へ置き、package scriptを追加せずCLIを実行します。

```sh
pnpm exec agent-hook-kit test
npx agent-hook-kit test
yarn exec agent-hook-kit test
```
