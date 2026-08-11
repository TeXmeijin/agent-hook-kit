import type {
  CodexPreToolUseInput,
  CodexUserPromptSubmitInput,
  FileChange,
  HookEffect,
  NativeResponse,
  ToolAfterEvent,
  ToolBeforeEvent,
  UserPromptSubmitEvent,
} from "../model.js";

interface CodexApplyPatchInput {
  readonly command: string;
}

export function decodeCodexPreToolUse(payload: unknown): ToolBeforeEvent {
  const input = parseCodexPreToolUseInput(payload);

  if (input.tool_name === "Bash") {
    const bash = parseCodexCommandInput(input.tool_input, "Codex Bash tool_input");

    return {
      schemaVersion: 1,
      id: input.tool_use_id,
      kind: "tool.before",
      runtime: "codex",
      cwd: input.cwd,
      sessionId: input.session_id,
      data: {
        tool: {
          kind: "shell",
          command: bash.command,
        },
      },
      source: {
        runtime: "codex",
        event: "PreToolUse",
        turnId: input.turn_id,
        toolName: input.tool_name,
        toolUseId: input.tool_use_id,
      },
    };
  }

  if (input.tool_name !== "apply_patch") {
    return {
      schemaVersion: 1,
      id: input.tool_use_id,
      kind: "tool.before",
      runtime: "codex",
      cwd: input.cwd,
      sessionId: input.session_id,
      data: {
        tool: {
          kind: "other",
          name: input.tool_name,
          input: input.tool_input,
        },
      },
      source: {
        runtime: "codex",
        event: "PreToolUse",
        turnId: input.turn_id,
        toolName: input.tool_name,
        toolUseId: input.tool_use_id,
      },
    };
  }

  const applyPatch = parseCodexApplyPatchInput(input.tool_input);

  return {
    schemaVersion: 1,
    id: input.tool_use_id,
    kind: "tool.before",
    runtime: "codex",
    cwd: input.cwd,
    sessionId: input.session_id,
    data: {
      tool: {
        kind: "file.mutation",
        changes: parseFileChanges(applyPatch.command),
      },
    },
    source: {
      runtime: "codex",
      event: "PreToolUse",
      turnId: input.turn_id,
      toolName: input.tool_name,
      toolUseId: input.tool_use_id,
    },
  };
}

export function encodeCodexPreToolUse(
  effects: readonly HookEffect[],
): NativeResponse {
  const denial = effects.find(
    (effect): effect is Extract<HookEffect, { kind: "deny-tool" }> =>
      effect.kind === "deny-tool",
  );

  if (denial === undefined) {
    const warnings = effects.flatMap((effect) =>
      effect.kind === "warn" ? [effect.message] : []
    );

    if (warnings.length > 0) {
      return {
        exitCode: 0,
        stdout: `${JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            additionalContext: warnings.join("\n"),
          },
        })}\n`,
        stderr: "",
      };
    }

    return {
      exitCode: 0,
      stdout: "",
      stderr: "",
    };
  }

  return {
    exitCode: 0,
    stdout: `${JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: denial.reason,
      },
    })}\n`,
    stderr: "",
  };
}

export function decodeCodexPostToolUse(payload: unknown): ToolAfterEvent {
  const input = expectRecord(payload, "Codex PostToolUse payload");
  if (input.hook_event_name !== "PostToolUse") {
    throw new TypeError("hook_event_name must be PostToolUse");
  }

  const before = decodeCodexPreToolUse({
    ...input,
    hook_event_name: "PreToolUse",
  });

  return {
    schemaVersion: 1,
    id: before.id,
    kind: "tool.after",
    runtime: "codex",
    cwd: before.cwd,
    sessionId: before.sessionId,
    data: {
      tool: before.data.tool,
      response: input.tool_response,
    },
    source: {
      runtime: "codex",
      event: "PostToolUse",
      turnId: expectString(input.turn_id, "turn_id"),
      toolName: before.source.toolName,
      toolUseId: before.source.toolUseId,
    },
  };
}

export function encodeCodexPostToolUse(
  effects: readonly HookEffect[],
): NativeResponse {
  const warnings = effects.flatMap((effect) =>
    effect.kind === "warn" ? [effect.message] : []
  );

  return warnings.length === 0
    ? { exitCode: 0, stdout: "", stderr: "" }
    : {
        exitCode: 0,
        stdout: `${JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PostToolUse",
            additionalContext: warnings.join("\n"),
          },
        })}\n`,
        stderr: "",
      };
}

export function decodeCodexUserPromptSubmit(
  payload: unknown,
): UserPromptSubmitEvent {
  const input = parseCodexUserPromptSubmitInput(payload);

  return {
    schemaVersion: 1,
    kind: "user.prompt.submit",
    runtime: "codex",
    cwd: input.cwd,
    sessionId: input.session_id,
    data: {
      prompt: input.prompt,
    },
    source: {
      runtime: "codex",
      event: "UserPromptSubmit",
      turnId: input.turn_id,
      model: input.model,
      ...(input.permission_mode === undefined
        ? {}
        : { permissionMode: input.permission_mode }),
    },
  };
}

export function encodeCodexUserPromptSubmit(
  effects: readonly HookEffect[],
): NativeResponse {
  const contexts = effects.flatMap((effect) =>
    effect.kind === "add-context" ? [effect.context] : []
  );

  if (contexts.length === 0) {
    return {
      exitCode: 0,
      stdout: "",
      stderr: "",
    };
  }

  return {
    exitCode: 0,
    stdout: `${JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "UserPromptSubmit",
        additionalContext: contexts.join("\n\n"),
      },
    })}\n`,
    stderr: "",
  };
}

function parseCodexPreToolUseInput(
  value: unknown,
): CodexPreToolUseInput {
  const input = expectRecord(value, "Codex PreToolUse payload");

  if (input.hook_event_name !== "PreToolUse") {
    throw new TypeError("hook_event_name must be PreToolUse");
  }

  return {
    session_id: expectString(input.session_id, "session_id"),
    transcript_path: expectString(
      input.transcript_path,
      "transcript_path",
    ),
    cwd: expectString(input.cwd, "cwd"),
    hook_event_name: "PreToolUse",
    turn_id: expectString(input.turn_id, "turn_id"),
    tool_name: expectString(input.tool_name, "tool_name"),
    tool_use_id: expectString(input.tool_use_id, "tool_use_id"),
    tool_input: input.tool_input,
  };
}

function parseCodexUserPromptSubmitInput(
  value: unknown,
): CodexUserPromptSubmitInput {
  const input = expectRecord(value, "Codex UserPromptSubmit payload");

  if (input.hook_event_name !== "UserPromptSubmit") {
    throw new TypeError("hook_event_name must be UserPromptSubmit");
  }

  const transcriptPath = input.transcript_path;
  if (transcriptPath !== null && typeof transcriptPath !== "string") {
    throw new TypeError("transcript_path must be a string or null");
  }

  const permissionMode = input.permission_mode;
  if (permissionMode !== undefined && typeof permissionMode !== "string") {
    throw new TypeError("permission_mode must be a string");
  }

  return {
    session_id: expectString(input.session_id, "session_id"),
    transcript_path: transcriptPath,
    cwd: expectString(input.cwd, "cwd"),
    hook_event_name: "UserPromptSubmit",
    model: expectString(input.model, "model"),
    turn_id: expectString(input.turn_id, "turn_id"),
    prompt: expectString(input.prompt, "prompt"),
    ...(permissionMode === undefined
      ? {}
      : { permission_mode: permissionMode }),
  };
}

function parseCodexApplyPatchInput(value: unknown): CodexApplyPatchInput {
  return parseCodexCommandInput(value, "Codex apply_patch tool_input");
}

function parseCodexCommandInput(
  value: unknown,
  name: string,
): CodexApplyPatchInput {
  const input = expectRecord(value, name);

  return {
    command: expectString(input.command, "command"),
  };
}

function parseFileChanges(patch: string): readonly FileChange[] {
  const changes: FileChange[] = [];
  const headerPattern = /^\*\*\* (Add|Update|Delete) File: (.+)$/gm;

  for (const match of patch.matchAll(headerPattern)) {
    const operation = match[1];
    const path = match[2];

    if (operation === undefined || path === undefined) {
      continue;
    }

    changes.push({
      path,
      operation:
        operation === "Add"
          ? "create"
          : operation === "Delete"
            ? "delete"
            : "update",
      representation: {
        kind: "patch",
        patch,
      },
    });
  }

  if (changes.length === 0) {
    throw new TypeError("apply_patch command contains no file changes");
  }

  return changes;
}

function expectRecord(
  value: unknown,
  name: string,
): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError(`${name} must be an object`);
  }

  return value as Record<string, unknown>;
}

function expectString(value: unknown, name: string): string {
  if (typeof value !== "string") {
    throw new TypeError(`${name} must be a string`);
  }

  return value;
}
