# Runtime compatibility

[English](./COMPATIBILITY.md) | [日本語](./COMPATIBILITY.ja.md)

Agent Hook Kit does not install Claude Code or Codex CLI. Those programs invoke
the Agent Hook Kit CLI and supply JSON through standard input.

The currently verified versions are:

| Runtime | Verified version | Minimum supported version |
|---|---:|---:|
| Claude Code | `2.1.222` | Not established |
| Codex CLI | `0.146.0` | Not established |
| Node.js | `22.22.0` | `22.18.0` |

The machine-readable source is [`compatibility.json`](./compatibility.json).
An exact verified version is recorded instead of claiming an untested version
range. Updating a runtime requires rerunning the raw-payload contract tests and
then updating both the manifest date and verified version.

Runtime input types are declared in [`src/model.ts`](./src/model.ts).
Validation and conversion are implemented separately:

| Runtime | Adapter |
|---|---|
| Claude Code | [`src/adapters/claude.ts`](./src/adapters/claude.ts) |
| Codex CLI | [`src/adapters/codex.ts`](./src/adapters/codex.ts) |

Known fields are validated at runtime. Unknown top-level fields are preserved
only when explicitly represented by a runtime source type; otherwise they are
ignored. A missing field or wrong field type produces an `adapter-error`
diagnostic without including payload content.

Diagnostics are returned by the in-process evaluation interface and covered by
contract tests. When the CLI receives `--error-log <path>`, it appends
payload-free adapter and startup errors as JSON Lines. No prompt, command,
path, patch, file content, or raw payload is written to that log.

Claude Code payload and response behavior is checked against the official
[Hooks reference](https://code.claude.com/docs/en/hooks). Codex CLI support is
verified against captured payload fixtures from the version recorded above.

`WorktreeCreate` and `WorktreeRemove` are Claude Code-specific events. Codex
CLI `0.146.0` does not expose corresponding native Hook events, so Agent Hook
Kit does not claim or emulate Codex support for that lifecycle.
