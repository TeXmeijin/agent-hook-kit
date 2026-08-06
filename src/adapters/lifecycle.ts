import type {
  AgentStopEvent,
  HookEffect,
  NativeResponse,
  Runtime,
  SessionStartEvent,
} from "../model.js";

export function decodeSessionStart(
  runtime: Runtime,
  payload: unknown,
): SessionStartEvent {
  const input = expectRecord(payload, "SessionStart payload");
  if (input.hook_event_name !== "SessionStart") {
    throw new TypeError("hook_event_name must be SessionStart");
  }

  return {
    schemaVersion: 1,
    kind: "session.start",
    runtime,
    cwd: expectString(input.cwd, "cwd"),
    sessionId: expectString(input.session_id, "session_id"),
    data: { source: optionalString(input.source) ?? "startup" },
    source: { runtime, event: "SessionStart" },
  };
}

export function decodeStop(runtime: Runtime, payload: unknown): AgentStopEvent {
  const input = expectRecord(payload, "Stop payload");
  if (input.hook_event_name !== "Stop") {
    throw new TypeError("hook_event_name must be Stop");
  }

  const lastAssistantMessage = optionalString(input.last_assistant_message);
  return {
    schemaVersion: 1,
    kind: "agent.stop",
    runtime,
    cwd: expectString(input.cwd, "cwd"),
    sessionId: expectString(input.session_id, "session_id"),
    data: {
      stopHookActive: input.stop_hook_active === true,
      ...(lastAssistantMessage === undefined ? {} : { lastAssistantMessage }),
    },
    source: { runtime, event: "Stop" },
  };
}

export function encodeSessionStart(
  effects: readonly HookEffect[],
): NativeResponse {
  const context = collectMessages(effects);
  return context.length === 0
    ? emptyResponse()
    : jsonResponse({
        hookSpecificOutput: {
          hookEventName: "SessionStart",
          additionalContext: context,
        },
      });
}

export function encodeStop(effects: readonly HookEffect[]): NativeResponse {
  const continuation = effects.find(
    (effect): effect is Extract<HookEffect, { kind: "continue-agent" }> =>
      effect.kind === "continue-agent",
  );
  const warnings = effects.flatMap((effect) =>
    effect.kind === "warn" ? [effect.message] : []
  );

  if (continuation !== undefined) {
    return jsonResponse({
      decision: "block",
      reason: continuation.reason,
      ...(warnings.length === 0 ? {} : { systemMessage: warnings.join("\n") }),
    });
  }
  return warnings.length === 0
    ? emptyResponse()
    : jsonResponse({ systemMessage: warnings.join("\n") });
}

function collectMessages(effects: readonly HookEffect[]): string {
  return effects.flatMap((effect) => {
    if (effect.kind === "warn") return [effect.message];
    if (effect.kind === "add-context") return [effect.context];
    return [];
  }).join("\n");
}

function emptyResponse(): NativeResponse {
  return { exitCode: 0, stdout: "", stderr: "" };
}

function jsonResponse(value: unknown): NativeResponse {
  return {
    exitCode: 0,
    stdout: `${JSON.stringify(value)}\n`,
    stderr: "",
  };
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

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
