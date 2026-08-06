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

## グローバルHookとしてinstallする

すべてのprojectで使うHookは、利用projectではなく、ユーザー設定用の専用directoryへversion固定でinstallします。`npm install -g`は使いません。

```text
~/.config/agent-hook-kit/
├── package.json
├── package-lock.json
├── agent-hooks.config.mts
├── functions/
├── tests/
└── logs/
```

最初に`~/.config/agent-hook-kit/package.json`を作成します。

```json
{
  "private": true,
  "type": "module",
  "dependencies": {
    "agent-hook-kit": "0.1.0-alpha.1"
  }
}
```

そのdirectoryでinstallします。

```sh
npm install --prefix "$HOME/.config/agent-hook-kit"
```

`agent-hooks.config.mts`と`functions/`の構成はproject-localの場合と同じです。Claude Codeでは`~/.claude/settings.json`、Codexでは`~/.codex/hooks.json`へ、次のcommandを必要なeventごとに追加します。

```text
# Claude Code
node "$HOME/.config/agent-hook-kit/node_modules/agent-hook-kit/dist/cli.js" run --runtime claude --config "$HOME/.config/agent-hook-kit/agent-hooks.config.mts" --error-log "$HOME/.config/agent-hook-kit/logs/errors.jsonl"

# Codex
node "$HOME/.config/agent-hook-kit/node_modules/agent-hook-kit/dist/cli.js" run --runtime codex --config "$HOME/.config/agent-hook-kit/agent-hooks.config.mts" --error-log "$HOME/.config/agent-hook-kit/logs/errors.jsonl"
```

`PreToolUse`と`PostToolUse`のmatcher、および先に登録できるeventの範囲は、後述の表と同じです。既存のHook設定は置き換えず、各eventの配列へAgent Hook Kitのentryを追加してください。versionを更新するときは、この専用directoryのpackage manifestとlockfileだけを更新します。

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

## 対応eventを登録する

Agent Hook Kitは`functions/`以下の`*.hook.ts`、`*.hook.mts`と、対応するJavaScriptファイルをファイル名順に自動で読み込みます。各DetectorとContextProviderには対象eventを`on`で指定します。Runtimeからeventを受け取ると、Agent Hook Kitが`on`の一致を判定し、対象の処理だけを実行します。

```ts
const detector = defineDetector({
  id: "example.detector",
  on: "tool.before",
  // ...
});
```

そのため、個別のHook Moduleを追加するたびにClaude CodeやCodexの設定を変更する必要はありません。将来利用する可能性があるeventも、次の範囲では先にAgent Hook Kitへ接続できます。

| Native event | Claude Code | Codex | Handlerがない場合 |
|---|---:|---:|---|
| `PreToolUse` | 対応 | 対応 | 空response |
| `PostToolUse` | 対応 | 対応 | 空response |
| `UserPromptSubmit` | 対応 | 対応 | 空response |
| `SessionStart` | 対応 | 対応 | 空response |
| `Stop` | 対応 | 対応 | 空response |
| `WorktreeRemove` | 対応 | 非対応 | 空response |
| `WorktreeCreate` | 対応 | 非対応 | 登録しない |

`WorktreeCreate`は例外です。このeventはresponseとしてworktree pathを必要とするため、`setWorktreePath()`を返すDetectorを実装してからClaude Codeへ登録してください。

自動読込では、`on`によって実行対象を絞る前にすべてのHook Moduleをimportします。Moduleのtop-levelには副作用のある処理を置かないでください。

## Tool matcherを設定する

`PreToolUse`と`PostToolUse`では、Agent Hook KitのAdapterが現在解釈できるtoolだけをmatcherへ指定します。

```text
Claude Code: Bash|Edit|Write|MultiEdit|NotebookEdit
Codex:       Bash|apply_patch
```

matcherは実行回数を減らすためだけの設定ではありません。未対応toolのpayloadをAgent Hook Kitへ渡さないための入力境界でもあります。未対応toolを渡すとAdapter errorになり、対象eventにfail-closedのenforce Detectorがある場合はtoolを拒否する可能性があります。

Hook Module内では、共通eventへ変換されたtoolの種類や内容を使って、さらに対象を絞り込みます。

```ts
detect({ event }) {
  if (event.data.tool.kind !== "file.mutation") return;
  // project固有の処理
}
```

Runtime設定のmatcherは対応toolの範囲を定め、各Hook Moduleは実際に処理するeventや条件を判定します。

## Hook testを実行する

testを`.claude/hooks/agent-hook-kit/tests/*.hook.test.mts`へ置き、package scriptを追加せずCLIを実行します。

```sh
pnpm exec agent-hook-kit test
npx agent-hook-kit test
yarn exec agent-hook-kit test
```
