# Agent Hook Kit

[English](./README.md) | [日本語](./README.ja.md)

Agent Hook Kitは、Claude CodeとCodex CLI向けのフックをTypeScriptで一度書き、両方で使うためのライブラリです。両者で異なる入出力はAgent Hook Kitが変換するため、フック本体の処理を共通化できます。

現在はalpha版です。導入方法は[インストールガイド](./INSTALLATION.ja.md)で説明しています。

## できること

例えば、次のフックは`package-lock.json`の直接編集を拒否します。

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

Claude CodeとCodex CLIから同じAgent Hook Kitの設定を呼び出すと、このモジュールの判定が両方で動きます。それぞれの入力形式に合わせて判定処理を二重に実装する必要はありません。

同じ仕組みで、次のようなフックを作れます。

- コマンド実行やファイル編集の前に、操作を許可・警告・拒否する
- ツール実行後の結果を検査する
- ユーザーがプロンプトを送信したとき、回答に必要な指示を追加する
- セッションの開始時やエージェントの停止時に処理を実行する

## 仕組み

Claude CodeとCodex CLIは、フックへ渡すデータと、フックから受け取る結果の形式が異なります。Agent Hook Kitはその違いを変換し、共通のTypeScriptコードを呼び出します。

```text
Claude Code ─┐
             ├─→ Agent Hook Kit ─→ 共通のフック ─→ 各CLI用の結果
Codex CLI ───┘
```

フックを書くときは、処理するタイミングを`on`で指定します。

| タイミング | `on`に指定する値 | 対応する実行環境 |
|---|---|---|
| ツール実行前 | `tool.before` | Claude Code / Codex CLI |
| ツール実行後 | `tool.after` | Claude Code / Codex CLI |
| プロンプト送信時 | `user.prompt.submit` | Claude Code / Codex CLI |
| セッション開始時 | `session.start` | Claude Code / Codex CLI |
| エージェント停止時 | `agent.stop` | Claude Code / Codex CLI |
| worktreeの作成・削除時 | `worktree.create` / `worktree.remove` | Claude Codeのみ |

実行環境ごとの差分と検証済みバージョンは[Runtime互換性](./COMPATIBILITY.ja.md)に記載しています。

## フックを増やす

フックは`*.hook.ts`または`*.hook.mts`として別々のファイルに置けます。付属の読み込み機能がファイル名順に自動で読み込むため、フックを追加するたびに登録用ファイルを編集する必要がなく、複数人で追加するときのGit上の競合も減らせます。

テストには付属のtestkitを利用できます。導入先の`package.json`へテストコマンドを追加しなくても、次のコマンドでフックのテストを実行できます。

```sh
npx agent-hook-kit test
```

ファイル配置、Claude CodeとCodex CLIへの登録、テストの書き方は[インストールガイド](./INSTALLATION.ja.md)を参照してください。

## ドキュメント

- [インストール](./INSTALLATION.ja.md)
- [アーキテクチャ](./ARCHITECTURE.ja.md)
- [Runtime互換性](./COMPATIBILITY.ja.md)
- [リリース](./RELEASING.ja.md)
