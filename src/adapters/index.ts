import {
  decodeClaudePreToolUse,
  decodeClaudePostToolUse,
  decodeClaudeUserPromptSubmit,
  encodeClaudePreToolUse,
  encodeClaudePostToolUse,
  encodeClaudeUserPromptSubmit,
} from "./claude.js";
import {
  decodeCodexPreToolUse,
  decodeCodexPostToolUse,
  decodeCodexUserPromptSubmit,
  encodeCodexPreToolUse,
  encodeCodexPostToolUse,
  encodeCodexUserPromptSubmit,
} from "./codex.js";
import type {
  HookEvent,
  HookEventKind,
  HookEffect,
  NativeHookEvent,
  NativeResponse,
  Runtime,
} from "../model.js";
import {
  decodeSessionStart,
  decodeStop,
  encodeSessionStart,
  encodeStop,
} from "./lifecycle.js";
import {
  decodeClaudeWorktreeCreate,
  decodeClaudeWorktreeRemove,
  encodeClaudeWorktreeCreate,
  encodeClaudeWorktreeRemove,
} from "./worktree.js";

export interface RuntimeAdapter {
  readonly eventKind: HookEventKind;
  decode(payload: unknown): HookEvent;
  encode(effects: readonly HookEffect[]): NativeResponse;
}

const runtimeAdapters: Readonly<
  Record<Runtime, Readonly<Partial<Record<NativeHookEvent, RuntimeAdapter>>>>
> =
  Object.freeze({
    claude: Object.freeze({
      PreToolUse: Object.freeze({
        eventKind: "tool.before",
        decode: decodeClaudePreToolUse,
        encode: encodeClaudePreToolUse,
      }),
      PostToolUse: Object.freeze({
        eventKind: "tool.after",
        decode: decodeClaudePostToolUse,
        encode: encodeClaudePostToolUse,
      }),
      UserPromptSubmit: Object.freeze({
        eventKind: "user.prompt.submit",
        decode: decodeClaudeUserPromptSubmit,
        encode: encodeClaudeUserPromptSubmit,
      }),
      SessionStart: Object.freeze({
        eventKind: "session.start",
        decode: (payload: unknown) => decodeSessionStart("claude", payload),
        encode: encodeSessionStart,
      }),
      Stop: Object.freeze({
        eventKind: "agent.stop",
        decode: (payload: unknown) => decodeStop("claude", payload),
        encode: encodeStop,
      }),
      WorktreeCreate: Object.freeze({
        eventKind: "worktree.create",
        decode: decodeClaudeWorktreeCreate,
        encode: encodeClaudeWorktreeCreate,
      }),
      WorktreeRemove: Object.freeze({
        eventKind: "worktree.remove",
        decode: decodeClaudeWorktreeRemove,
        encode: encodeClaudeWorktreeRemove,
      }),
    }),
    codex: Object.freeze({
      PreToolUse: Object.freeze({
        eventKind: "tool.before",
        decode: decodeCodexPreToolUse,
        encode: encodeCodexPreToolUse,
      }),
      PostToolUse: Object.freeze({
        eventKind: "tool.after",
        decode: decodeCodexPostToolUse,
        encode: encodeCodexPostToolUse,
      }),
      UserPromptSubmit: Object.freeze({
        eventKind: "user.prompt.submit",
        decode: decodeCodexUserPromptSubmit,
        encode: encodeCodexUserPromptSubmit,
      }),
      SessionStart: Object.freeze({
        eventKind: "session.start",
        decode: (payload: unknown) => decodeSessionStart("codex", payload),
        encode: encodeSessionStart,
      }),
      Stop: Object.freeze({
        eventKind: "agent.stop",
        decode: (payload: unknown) => decodeStop("codex", payload),
        encode: encodeStop,
      }),
    }),
  });

export function getRuntimeAdapter(
  runtime: Runtime,
  nativeEvent: NativeHookEvent,
): RuntimeAdapter {
  const adapter = runtimeAdapters[runtime][nativeEvent];
  if (adapter === undefined) {
    throw new TypeError(`${runtime} does not support ${nativeEvent}`);
  }
  return adapter;
}
