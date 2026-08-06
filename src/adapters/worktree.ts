import type {
  ClaudeWorktreeCreateInput,
  ClaudeWorktreeRemoveInput,
  HookEffect,
  NativeResponse,
  WorktreeCreateEvent,
  WorktreeRemoveEvent,
} from "../model.js";

export function decodeClaudeWorktreeCreate(
  payload: unknown,
): WorktreeCreateEvent {
  const input = parseWorktreeCreateInput(payload);
  return {
    schemaVersion: 1,
    kind: "worktree.create",
    runtime: "claude",
    cwd: input.cwd,
    sessionId: input.session_id,
    data: { name: input.name },
    source: {
      runtime: "claude",
      event: "WorktreeCreate",
      ...(input.permission_mode === undefined
        ? {}
        : { permissionMode: input.permission_mode }),
    },
  };
}

export function encodeClaudeWorktreeCreate(
  effects: readonly HookEffect[],
): NativeResponse {
  const result = effects.find(
    (effect): effect is Extract<HookEffect, { kind: "set-worktree-path" }> =>
      effect.kind === "set-worktree-path",
  );
  const messages = collectMessages(effects);

  if (result === undefined) {
    return {
      exitCode: 1,
      stdout: "",
      stderr: `${messages || "WorktreeCreate did not produce a worktree path"}\n`,
    };
  }
  return {
    exitCode: 0,
    stdout: `${result.path}\n`,
    stderr: messages.length === 0 ? "" : `${messages}\n`,
  };
}

export function decodeClaudeWorktreeRemove(
  payload: unknown,
): WorktreeRemoveEvent {
  const input = parseWorktreeRemoveInput(payload);
  return {
    schemaVersion: 1,
    kind: "worktree.remove",
    runtime: "claude",
    cwd: input.cwd,
    sessionId: input.session_id,
    data: { path: input.worktree_path },
    source: {
      runtime: "claude",
      event: "WorktreeRemove",
      ...(input.permission_mode === undefined
        ? {}
        : { permissionMode: input.permission_mode }),
    },
  };
}

export function encodeClaudeWorktreeRemove(
  effects: readonly HookEffect[],
): NativeResponse {
  const messages = collectMessages(effects);
  return {
    exitCode: 0,
    stdout: "",
    stderr: messages.length === 0 ? "" : `${messages}\n`,
  };
}

function parseWorktreeCreateInput(value: unknown): ClaudeWorktreeCreateInput {
  const input = expectRecord(value, "Claude WorktreeCreate payload");
  if (input.hook_event_name !== "WorktreeCreate") {
    throw new TypeError("hook_event_name must be WorktreeCreate");
  }
  return {
    session_id: expectString(input.session_id, "session_id"),
    transcript_path: expectString(input.transcript_path, "transcript_path"),
    cwd: expectString(input.cwd, "cwd"),
    hook_event_name: "WorktreeCreate",
    name: expectString(input.name, "name"),
    ...readPermissionMode(input.permission_mode),
  };
}

function parseWorktreeRemoveInput(value: unknown): ClaudeWorktreeRemoveInput {
  const input = expectRecord(value, "Claude WorktreeRemove payload");
  if (input.hook_event_name !== "WorktreeRemove") {
    throw new TypeError("hook_event_name must be WorktreeRemove");
  }
  return {
    session_id: expectString(input.session_id, "session_id"),
    transcript_path: expectString(input.transcript_path, "transcript_path"),
    cwd: expectString(input.cwd, "cwd"),
    hook_event_name: "WorktreeRemove",
    worktree_path: expectString(input.worktree_path, "worktree_path"),
    ...readPermissionMode(input.permission_mode),
  };
}

function collectMessages(effects: readonly HookEffect[]): string {
  return effects.flatMap((effect) => {
    if (effect.kind === "warn") return [effect.message];
    if (effect.kind === "deny-tool") return [effect.reason];
    return [];
  }).join("\n");
}

function readPermissionMode(
  value: unknown,
): { readonly permission_mode?: string } {
  if (value === undefined) return {};
  if (typeof value !== "string") {
    throw new TypeError("permission_mode must be a string");
  }
  return { permission_mode: value };
}

function expectRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

function expectString(value: unknown, label: string): string {
  if (typeof value !== "string") throw new TypeError(`${label} must be a string`);
  return value;
}
