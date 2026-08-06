export type {
  AddContextEffect,
  AgentStopEvent,
  CanonicalTool,
  AdvisoryEffect,
  ClaudeRuntimeSource,
  ClaudePostToolUseSource,
  CodexRuntimeSource,
  CodexPostToolUseSource,
  ContextProvider,
  ContinueAgentEffect,
  ContextProviderDefinition,
  Detection,
  Detector,
  DetectorDefinition,
  DetectorIntent,
  FailureMode,
  FileChange,
  HookEffect,
  HookEvent,
  HookEventKind,
  NativeHookEvent,
  Runtime,
  RuntimeSource,
  SessionStartEvent,
  SetWorktreePathEffect,
  ToolAfterEvent,
  UserPromptSubmitEvent,
  WarnEffect,
  WorktreeCreateEvent,
  WorktreeRemoveEvent,
} from "./model.js";
export {
  defineContextProvider,
  defineDetector,
  defineHookModule,
  defineHooks,
  type HookModule,
  type HookProgram,
} from "./program.js";
export { loadHookModules } from "./module-loader.js";

export function addContext(context: string): {
  readonly kind: "add-context";
  readonly context: string;
} {
  return Object.freeze({
    kind: "add-context",
    context,
  });
}

export function deny(reason: string): {
  readonly kind: "deny-tool";
  readonly reason: string;
} {
  return Object.freeze({
    kind: "deny-tool",
    reason,
  });
}

export function warn(message: string): {
  readonly kind: "warn";
  readonly message: string;
} {
  return Object.freeze({
    kind: "warn",
    message,
  });
}

export function continueAgent(reason: string): {
  readonly kind: "continue-agent";
  readonly reason: string;
} {
  return Object.freeze({ kind: "continue-agent", reason });
}

export function setWorktreePath(path: string): {
  readonly kind: "set-worktree-path";
  readonly path: string;
} {
  return Object.freeze({ kind: "set-worktree-path", path });
}
