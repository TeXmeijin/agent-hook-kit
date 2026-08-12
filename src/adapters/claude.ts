import type {
  ClaudePreToolUseInput,
  ClaudeUserPromptSubmitInput,
  HookEffect,
  NativeResponse,
  ToolAfterEvent,
  ToolBeforeEvent,
  UserPromptSubmitEvent,
} from "../model.js";

interface ClaudeEditInput {
  readonly file_path: string;
  readonly old_string: string;
  readonly new_string: string;
  readonly replace_all?: boolean;
}

interface ClaudeWriteInput {
  readonly file_path: string;
  readonly content: string;
}

interface ClaudeBashInput {
  readonly command: string;
}

interface ClaudeMultiEditInput {
  readonly file_path: string;
}

interface ClaudeNotebookEditInput {
  readonly notebook_path: string;
}

export function decodeClaudePreToolUse(payload: unknown): ToolBeforeEvent {
  const input = parseClaudePreToolUseInput(payload);

  if (input.tool_name === "Bash") {
    const bash = parseClaudeBashInput(input.tool_input);

    return {
      schemaVersion: 1,
      id: input.tool_use_id,
      kind: "tool.before",
      runtime: "claude",
      cwd: input.cwd,
      sessionId: input.session_id,
      data: {
        tool: {
          kind: "shell",
          command: bash.command,
        },
      },
      source: {
        runtime: "claude",
        event: "PreToolUse",
        toolName: input.tool_name,
        toolUseId: input.tool_use_id,
      },
    };
  }

  if (input.tool_name === "MultiEdit" || input.tool_name === "NotebookEdit") {
    const path = input.tool_name === "MultiEdit"
      ? parseClaudeMultiEditInput(input.tool_input).file_path
      : parseClaudeNotebookEditInput(input.tool_input).notebook_path;

    return {
      schemaVersion: 1,
      id: input.tool_use_id,
      kind: "tool.before",
      runtime: "claude",
      cwd: input.cwd,
      sessionId: input.session_id,
      data: {
        tool: {
          kind: "file.mutation",
          changes: [{
            path,
            operation: "update",
            representation: { kind: "unknown" },
          }],
        },
      },
      source: {
        runtime: "claude",
        event: "PreToolUse",
        toolName: input.tool_name,
        toolUseId: input.tool_use_id,
      },
    };
  }

  if (input.tool_name !== "Edit" && input.tool_name !== "Write") {
    return {
      schemaVersion: 1,
      id: input.tool_use_id,
      kind: "tool.before",
      runtime: "claude",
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
        runtime: "claude",
        event: "PreToolUse",
        toolName: input.tool_name,
        toolUseId: input.tool_use_id,
      },
    };
  }

  const change = input.tool_name === "Edit"
    ? toEditChange(parseClaudeEditInput(input.tool_input))
    : toWriteChange(parseClaudeWriteInput(input.tool_input));

  return {
    schemaVersion: 1,
    id: input.tool_use_id,
    kind: "tool.before",
    runtime: "claude",
    cwd: input.cwd,
    sessionId: input.session_id,
    data: {
      tool: {
        kind: "file.mutation",
        changes: [change],
      },
    },
    source: {
      runtime: "claude",
      event: "PreToolUse",
      toolName: input.tool_name,
      toolUseId: input.tool_use_id,
    },
  };
}

export function encodeClaudePreToolUse(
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

export function decodeClaudePostToolUse(payload: unknown): ToolAfterEvent {
  const input = expectRecord(payload, "Claude PostToolUse payload");
  if (input.hook_event_name !== "PostToolUse") {
    throw new TypeError("hook_event_name must be PostToolUse");
  }

  const before = decodeClaudePreToolUse({
    ...input,
    hook_event_name: "PreToolUse",
  });

  return {
    schemaVersion: 1,
    id: before.id,
    kind: "tool.after",
    runtime: "claude",
    cwd: before.cwd,
    sessionId: before.sessionId,
    data: {
      tool: before.data.tool,
      response: input.tool_response,
    },
    source: {
      runtime: "claude",
      event: "PostToolUse",
      toolName: before.source.toolName,
      toolUseId: before.source.toolUseId,
    },
  };
}

export function encodeClaudePostToolUse(
  effects: readonly HookEffect[],
): NativeResponse {
  return encodePostToolUse(effects);
}

export function decodeClaudeUserPromptSubmit(
  payload: unknown,
): UserPromptSubmitEvent {
  const input = parseClaudeUserPromptSubmitInput(payload);

  return {
    schemaVersion: 1,
    kind: "user.prompt.submit",
    runtime: "claude",
    cwd: input.cwd,
    sessionId: input.session_id,
    data: {
      prompt: input.prompt,
    },
    source: {
      runtime: "claude",
      event: "UserPromptSubmit",
      ...(input.permission_mode === undefined
        ? {}
        : { permissionMode: input.permission_mode }),
    },
  };
}

export function encodeClaudeUserPromptSubmit(
  effects: readonly HookEffect[],
): NativeResponse {
  return encodeUserPromptSubmit(effects);
}

function parseClaudePreToolUseInput(
  value: unknown,
): ClaudePreToolUseInput {
  const input = expectRecord(value, "Claude PreToolUse payload");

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
    tool_name: expectString(input.tool_name, "tool_name"),
    tool_use_id: expectString(input.tool_use_id, "tool_use_id"),
    tool_input: input.tool_input,
  };
}

function parseClaudeMultiEditInput(value: unknown): ClaudeMultiEditInput {
  const input = expectRecord(value, "Claude MultiEdit tool_input");
  return { file_path: expectString(input.file_path, "file_path") };
}

function parseClaudeNotebookEditInput(
  value: unknown,
): ClaudeNotebookEditInput {
  const input = expectRecord(value, "Claude NotebookEdit tool_input");
  return {
    notebook_path: expectString(input.notebook_path, "notebook_path"),
  };
}

function parseClaudeUserPromptSubmitInput(
  value: unknown,
): ClaudeUserPromptSubmitInput {
  const input = expectRecord(value, "Claude UserPromptSubmit payload");

  if (input.hook_event_name !== "UserPromptSubmit") {
    throw new TypeError("hook_event_name must be UserPromptSubmit");
  }

  const permissionMode = input.permission_mode;
  if (permissionMode !== undefined && typeof permissionMode !== "string") {
    throw new TypeError("permission_mode must be a string");
  }

  return {
    session_id: expectString(input.session_id, "session_id"),
    transcript_path: expectString(input.transcript_path, "transcript_path"),
    cwd: expectString(input.cwd, "cwd"),
    hook_event_name: "UserPromptSubmit",
    prompt: expectString(input.prompt, "prompt"),
    ...(permissionMode === undefined
      ? {}
      : { permission_mode: permissionMode }),
  };
}

function encodeUserPromptSubmit(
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

function encodePostToolUse(effects: readonly HookEffect[]): NativeResponse {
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

function parseClaudeEditInput(value: unknown): ClaudeEditInput {
  const input = expectRecord(value, "Claude Edit tool_input");
  const replaceAll = input.replace_all;

  if (replaceAll !== undefined && typeof replaceAll !== "boolean") {
    throw new TypeError("replace_all must be a boolean");
  }

  return {
    file_path: expectString(input.file_path, "file_path"),
    old_string: expectString(input.old_string, "old_string"),
    new_string: expectString(input.new_string, "new_string"),
    ...(replaceAll === undefined ? {} : { replace_all: replaceAll }),
  };
}

function parseClaudeWriteInput(value: unknown): ClaudeWriteInput {
  const input = expectRecord(value, "Claude Write tool_input");

  return {
    file_path: expectString(input.file_path, "file_path"),
    content: expectString(input.content, "content"),
  };
}

function parseClaudeBashInput(value: unknown): ClaudeBashInput {
  const input = expectRecord(value, "Claude Bash tool_input");

  return {
    command: expectString(input.command, "command"),
  };
}

function toEditChange(edit: ClaudeEditInput) {
  return {
    path: edit.file_path,
    operation: "update" as const,
    representation: {
      kind: "edit" as const,
      oldText: edit.old_string,
      newText: edit.new_string,
      replaceAll: edit.replace_all ?? false,
    },
  };
}

function toWriteChange(write: ClaudeWriteInput) {
  return {
    path: write.file_path,
    operation: "unknown" as const,
    representation: {
      kind: "replacement" as const,
      content: write.content,
    },
  };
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
