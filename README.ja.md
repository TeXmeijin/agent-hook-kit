# Agent Hook Kit

[English](./README.md) | [日本語](./README.ja.md)

Agent Hook Kitは、同じHookプログラムをClaude CodeとCodex CLIの両方で動かすためのTypeScriptフレームワークです。

各runtimeのJSON payloadを共通eventへ変換し、型付きのDetectorまたはContextProviderを実行して、その結果を各runtimeが期待するresponseへ戻します。

```text
Claude Code / Codex
        ↓ runtime固有のHook JSON
Runtime Adapter
        ↓ 型付き共通event
Detector / ContextProvider
        ↓ Hook effect
Runtime Adapter
        ↓ runtime固有のHook response
Claude Code / Codex
```

実装済みevent:

- tool実行の前後
- user promptの送信
- session開始
- agent停止
- worktreeの作成と削除（Claude Code固有のlifecycle）

Repository構成:

```text
src/adapters/   runtime payloadのdecodeとresponseのencode
src/model.ts    共通event、runtime固有source、effect
src/kernel.ts   Hookの評価
src/module-loader.ts  project Hook Moduleの自動読込
src/testkit/    契約test用fixture
examples/       環境に依存しない利用例
```

Project Hookは、競合しにくい複数のModuleへ分割できます。root configは、`*.hook.ts`または対応するコンパイル済みJavaScriptだけを、ファイル名順で確定的に読み込みます。

```ts
import { defineHooks, loadHookModules } from "agent-hook-kit";

const modules = await loadHookModules(new URL("./functions/", import.meta.url));
export default defineHooks({ modules });
```

利用projectがES moduleとして設定されていない場合は、`.mts` / `.hook.mts`を使用します。同じHook IDが重複している場合は、同じruleを二重実行せず、config読込時に失敗します。

CLIへ`--error-log <path>`を渡すと、payloadを含まないAdapter errorと起動errorを、確認しやすいJSON Linesファイルへ記録できます。

Project Hookのtestにpackage scriptは不要です。testを`.claude/hooks/<hook-directory>/tests/*.hook.test.ts`（または`.mts`）へ置き、利用中のpackage managerからCLIを実行します。例えばpnpmでは次のように実行します。

```sh
pnpm exec agent-hook-kit test
```

CLIは単一のtest directoryを探索し、test Moduleをファイル名順に読み込み、契約違反があれば0以外の終了codeを返します。標準外の配置や候補が複数ある場合に限り、`--tests <path>`で明示できます。

このpackageはalpha版としてnpmで公開されています。

- [インストール](./INSTALLATION.ja.md)
- [アーキテクチャ](./ARCHITECTURE.ja.md)
- [Runtime互換性](./COMPATIBILITY.ja.md)
- [リリース](./RELEASING.ja.md)
