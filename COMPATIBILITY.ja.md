# Runtime互換性

[English](./COMPATIBILITY.md) | [日本語](./COMPATIBILITY.ja.md)

Agent Hook KitはClaude CodeやCodex CLIをinstallしません。これらのprogramがAgent Hook Kit CLIを呼び出し、標準入力からJSONを渡します。

現在検証済みのversionは次のとおりです。

| Runtime | 検証済みversion | 最小対応version |
|---|---:|---:|
| Claude Code | `2.1.222` | 未確定 |
| Codex CLI | `0.146.0` | 未確定 |
| Node.js | `22.22.0` | `22.18.0` |

機械可読な正本は[`compatibility.json`](./compatibility.json)です。未検証のversion範囲を対応済みとせず、実際に検証したversionを記録します。Runtimeを更新する際はraw payloadの契約testを再実行し、manifestの日付と検証済みversionを更新します。

Runtimeの入力型は[`src/model.ts`](./src/model.ts)で宣言します。検証と変換はruntimeごとに分離して実装します。

| Runtime | Adapter |
|---|---|
| Claude Code | [`src/adapters/claude.ts`](./src/adapters/claude.ts) |
| Codex CLI | [`src/adapters/codex.ts`](./src/adapters/codex.ts) |

既知のfieldはruntimeで検証します。未知のtop-level fieldは、runtime source型で明示的に表現されている場合だけ保持し、それ以外は無視します。必須fieldの欠落や型の不一致がある場合は、payload本文を含まない`adapter-error`診断を生成します。

診断はprocess内の評価interfaceから返され、契約testの対象になります。CLIへ`--error-log <path>`を渡した場合は、payloadを含まないAdapter errorと起動errorをJSON Lines形式で追記します。prompt、command、path、patch、file内容、raw payloadはログへ書き込みません。

Claude Codeのpayloadとresponseの挙動は、公式の[Hooks reference](https://code.claude.com/docs/en/hooks)に照らして確認します。Codex CLIの対応は、上記versionで取得したpayload fixtureを使って検証します。

`WorktreeCreate`と`WorktreeRemove`はClaude Code固有のeventです。Codex CLI `0.146.0`には対応する標準Hook eventがないため、Agent Hook KitはこのlifecycleのCodex対応を表明せず、独自の模倣も行いません。
