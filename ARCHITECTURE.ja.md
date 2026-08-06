# アーキテクチャ

[English](./ARCHITECTURE.md) | [日本語](./ARCHITECTURE.ja.md)

Agent Hook Kitは、runtime固有の入出力と再利用可能なHook処理を分離する。各projectはHook定義を所有し、packageはpayload検証、共通型、処理の実行、runtime固有responseへの変換を担う。

## Hookの実行経路

```mermaid
flowchart TB
    A[Claude Code設定] --> C[Agent Hook Kit CLI]
    B[Codex Hook設定] --> C
    C --> D[Runtime Adapterでdecode]
    D --> E[型付き共通Event]
    E --> F[Hook Kernel]
    F --> M[Hook Module]
    M --> G[Detector]
    M --> H[ContextProvider]
    G --> I[Hook Effect]
    H --> I
    I --> J[Runtime Adapterでencode]
    J --> K[標準出力と終了code]
```

## 一回のHook呼び出し

```mermaid
sequenceDiagram
    participant R as Coding Agent Runtime
    participant C as CLI
    participant A as Runtime Adapter
    participant K as Hook Kernel
    participant P as Project Hook Program

    R->>C: 標準入力へruntime固有JSON
    C->>A: runtimeとeventに応じてdecode
    alt payloadが既知の契約と一致する
        A-->>K: 型付き共通Event
        K->>P: 対象のProviderとDetectorを実行
        P-->>K: Hook Effect
        K->>A: Effectを渡す
        A-->>C: runtime固有response
        C-->>R: JSONまたは空の標準出力
    else 必須fieldの欠落または型の不一致
        A-->>K: Adapter Error
        K-->>C: 入力本文を含まない診断と失敗時方針
        C-->>R: runtime固有の許可または拒否response
    end
```

## 型とAdapterの配置

```text
src/model.ts
  runtime固有の入力型
  共通Hook Event
  runtime固有Sourceの拡張型
  Hook Effect

src/adapters/claude.ts
  Claude Code payloadのruntime検証
  Claude Code JSONから共通Eventへの変換
  Hook EffectからClaude Code responseへの変換

src/adapters/codex.ts
  Codex CLI payloadのruntime検証
  Codex JSONから共通Eventへの変換
  Hook EffectからCodex responseへの変換

src/kernel.ts
  失敗時方針
  DetectorとContextProviderの実行
  process内診断
```

## 利用project内の配置

利用projectはAgent Hook Kitを開発用dependencyとしてinstallする。固有のルールは共有しやすい`.claude/hooks/agent-hook-kit/`へ置き、中央のconfigと個別のHook Moduleを分離する。

```text
project/
├── .claude/
│   └── hooks/
│       └── agent-hook-kit/
│           ├── agent-hooks.config.ts
│           ├── functions/
│           │   ├── protect-files.hook.ts
│           │   └── review-output.hook.ts
│           └── tests/
│               ├── protect-files.hook.test.ts
│               └── review-output.hook.test.ts
├── package.json
├── lockfile
└── node_modules/
    └── agent-hook-kit/
```

フレームワーク本体をproject固有のhidden directoryへコピーしない。各projectがpackage versionを独立して選択し、lockfileへ記録する。

`agent-hooks.config.ts`は`loadHookModules()`で`functions/*.hook.ts`をファイル名順に読込する。各Moduleは`defineHookModule()`の戻り値をdefault exportする。Hook追加時に中央の登録配列を変更しないため、複数人が別々のHookを追加しても同じ行で競合しにくい。同じIDが複数のModuleに存在する場合はconfig読込時に失敗させ、意図しない二重実行を防ぐ。ES moduleとして構成されていないprojectでは`.mts`と`.hook.mts`を使用する。

Hook testは`defineHookTest()`で定義し、`.claude/hooks/*/tests/*.hook.test.ts`へ置く。`agent-hook-kit test`はprojectから唯一のtest directoryを探索し、各testをファイル名順に実行する。利用projectの`package.json`へ個別test scriptや中央のtest一覧を追加する必要はない。test directoryが複数ある特殊構成だけ`--tests`で明示する。

## 現在の観測範囲

Kernelは、error分類、runtime、event、失敗時方針からなる、入力本文を含まない診断を生成する。raw prompt、command、path、patch、file内容は診断に含めない。

CLIへ`--error-log <path>`を指定した場合だけ、Adapterの契約不一致とCLI起動失敗をJSON Lines形式で記録する。ログ位置をruntimeのHook設定へ明記することで、初見のエージェントも設定から辿れる。Hook呼び出し回数の収集や外部送信は行わない。
