export type Runtime = "claude" | "codex";

export type DetectorIntent = "enforce" | "advise" | "observe";

export type FailureMode = "open" | "closed";

export type HookEventKind =
  | "tool.before"
  | "tool.after"
  | "user.prompt.submit"
  | "session.start"
  | "agent.stop"
  | "worktree.create"
  | "worktree.remove";

export type NativeHookEvent =
  | "PreToolUse"
  | "PostToolUse"
  | "UserPromptSubmit"
  | "SessionStart"
  | "Stop"
  | "WorktreeCreate"
  | "WorktreeRemove";

export interface FileChange {
  readonly path: string;
  readonly operation: "create" | "update" | "delete" | "move" | "unknown";
  readonly previousPath?: string;
  readonly representation:
    | {
        readonly kind: "replacement";
        readonly content: string;
      }
    | {
        readonly kind: "edit";
        readonly oldText: string;
        readonly newText: string;
        readonly replaceAll: boolean;
      }
    | {
        readonly kind: "patch";
        readonly patch: string;
      }
    | {
        readonly kind: "unknown";
      };
}

export type CanonicalTool =
  | {
      readonly kind: "shell";
      readonly command: string;
    }
  | {
      readonly kind: "file.mutation";
      readonly changes: readonly FileChange[];
    }
  | {
      readonly kind: "other";
      readonly name: string;
      readonly input: unknown;
    };

export interface ClaudePreToolUseInput {
  readonly session_id: string;
  readonly transcript_path: string;
  readonly cwd: string;
  readonly hook_event_name: "PreToolUse";
  readonly tool_name: string;
  readonly tool_use_id: string;
  readonly tool_input: unknown;
}

export interface CodexPreToolUseInput {
  readonly session_id: string;
  readonly transcript_path: string;
  readonly cwd: string;
  readonly hook_event_name: "PreToolUse";
  readonly turn_id: string;
  readonly tool_name: string;
  readonly tool_use_id: string;
  readonly tool_input: unknown;
}

export interface ClaudeUserPromptSubmitInput {
  readonly session_id: string;
  readonly transcript_path: string;
  readonly cwd: string;
  readonly permission_mode?: string;
  readonly hook_event_name: "UserPromptSubmit";
  readonly prompt: string;
}

export interface CodexUserPromptSubmitInput {
  readonly session_id: string;
  readonly transcript_path: string | null;
  readonly cwd: string;
  readonly permission_mode?: string;
  readonly hook_event_name: "UserPromptSubmit";
  readonly model: string;
  readonly turn_id: string;
  readonly prompt: string;
}

export interface ClaudeWorktreeCreateInput {
  readonly session_id: string;
  readonly transcript_path: string;
  readonly cwd: string;
  readonly permission_mode?: string;
  readonly hook_event_name: "WorktreeCreate";
  readonly name: string;
}

export interface ClaudeWorktreeRemoveInput {
  readonly session_id: string;
  readonly transcript_path: string;
  readonly cwd: string;
  readonly permission_mode?: string;
  readonly hook_event_name: "WorktreeRemove";
  readonly worktree_path: string;
}

export interface ClaudeRuntimeSource {
  readonly runtime: "claude";
  readonly event: "PreToolUse";
  readonly toolName: string;
  readonly toolUseId: string;
}

export interface CodexRuntimeSource {
  readonly runtime: "codex";
  readonly event: "PreToolUse";
  readonly turnId: string;
  readonly toolName: string;
  readonly toolUseId: string;
}

export interface ClaudePostToolUseSource {
  readonly runtime: "claude";
  readonly event: "PostToolUse";
  readonly toolName: string;
  readonly toolUseId: string;
}

export interface CodexPostToolUseSource {
  readonly runtime: "codex";
  readonly event: "PostToolUse";
  readonly turnId: string;
  readonly toolName: string;
  readonly toolUseId: string;
}

export interface ClaudeUserPromptSubmitSource {
  readonly runtime: "claude";
  readonly event: "UserPromptSubmit";
  readonly permissionMode?: string;
}

export interface CodexUserPromptSubmitSource {
  readonly runtime: "codex";
  readonly event: "UserPromptSubmit";
  readonly turnId: string;
  readonly model: string;
  readonly permissionMode?: string;
}

export interface ClaudeWorktreeCreateSource {
  readonly runtime: "claude";
  readonly event: "WorktreeCreate";
  readonly permissionMode?: string;
}

export interface ClaudeWorktreeRemoveSource {
  readonly runtime: "claude";
  readonly event: "WorktreeRemove";
  readonly permissionMode?: string;
}

export type RuntimeSource =
  | ClaudeRuntimeSource
  | CodexRuntimeSource
  | ClaudePostToolUseSource
  | CodexPostToolUseSource
  | ClaudeUserPromptSubmitSource
  | CodexUserPromptSubmitSource
  | ClaudeWorktreeCreateSource
  | ClaudeWorktreeRemoveSource;

interface ToolBeforeEventBase {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly kind: "tool.before";
  readonly cwd: string;
  readonly sessionId: string;
  readonly data: {
    readonly tool: CanonicalTool;
  };
}

export type ToolBeforeEvent = ToolBeforeEventBase & (
  | {
      readonly runtime: "claude";
      readonly source: ClaudeRuntimeSource;
    }
  | {
      readonly runtime: "codex";
      readonly source: CodexRuntimeSource;
    }
);

interface ToolAfterEventBase {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly kind: "tool.after";
  readonly cwd: string;
  readonly sessionId: string;
  readonly data: {
    readonly tool: CanonicalTool;
    readonly response: unknown;
  };
}

export type ToolAfterEvent = ToolAfterEventBase & (
  | {
      readonly runtime: "claude";
      readonly source: ClaudePostToolUseSource;
    }
  | {
      readonly runtime: "codex";
      readonly source: CodexPostToolUseSource;
    }
);

interface UserPromptSubmitEventBase {
  readonly schemaVersion: 1;
  readonly kind: "user.prompt.submit";
  readonly cwd: string;
  readonly sessionId: string;
  readonly data: {
    readonly prompt: string;
  };
}

export type UserPromptSubmitEvent = UserPromptSubmitEventBase & (
  | {
      readonly runtime: "claude";
      readonly source: ClaudeUserPromptSubmitSource;
    }
  | {
      readonly runtime: "codex";
      readonly source: CodexUserPromptSubmitSource;
    }
);

export interface SessionStartEvent {
  readonly schemaVersion: 1;
  readonly kind: "session.start";
  readonly runtime: Runtime;
  readonly cwd: string;
  readonly sessionId: string;
  readonly data: {
    readonly source: string;
  };
  readonly source: {
    readonly runtime: Runtime;
    readonly event: "SessionStart";
  };
}

export interface AgentStopEvent {
  readonly schemaVersion: 1;
  readonly kind: "agent.stop";
  readonly runtime: Runtime;
  readonly cwd: string;
  readonly sessionId: string;
  readonly data: {
    readonly stopHookActive: boolean;
    readonly lastAssistantMessage?: string;
  };
  readonly source: {
    readonly runtime: Runtime;
    readonly event: "Stop";
  };
}

export interface WorktreeCreateEvent {
  readonly schemaVersion: 1;
  readonly kind: "worktree.create";
  readonly runtime: "claude";
  readonly cwd: string;
  readonly sessionId: string;
  readonly data: {
    readonly name: string;
  };
  readonly source: ClaudeWorktreeCreateSource;
}

export interface WorktreeRemoveEvent {
  readonly schemaVersion: 1;
  readonly kind: "worktree.remove";
  readonly runtime: "claude";
  readonly cwd: string;
  readonly sessionId: string;
  readonly data: {
    readonly path: string;
  };
  readonly source: ClaudeWorktreeRemoveSource;
}

export type HookEvent<K extends HookEventKind = HookEventKind> =
  K extends "tool.before"
    ? ToolBeforeEvent
    : K extends "tool.after"
      ? ToolAfterEvent
    : K extends "user.prompt.submit"
      ? UserPromptSubmitEvent
      : K extends "session.start"
        ? SessionStartEvent
        : K extends "agent.stop"
          ? AgentStopEvent
          : K extends "worktree.create"
            ? WorktreeCreateEvent
            : K extends "worktree.remove"
              ? WorktreeRemoveEvent
              : never;

export interface DenyToolEffect {
  readonly kind: "deny-tool";
  readonly reason: string;
}

export interface WarnEffect {
  readonly kind: "warn";
  readonly message: string;
}

export interface AddContextEffect {
  readonly kind: "add-context";
  readonly context: string;
}

export interface ContinueAgentEffect {
  readonly kind: "continue-agent";
  readonly reason: string;
}

export interface SetWorktreePathEffect {
  readonly kind: "set-worktree-path";
  readonly path: string;
}

export type AdvisoryEffect = WarnEffect;

export type HookEffect =
  | DenyToolEffect
  | AdvisoryEffect
  | AddContextEffect
  | ContinueAgentEffect
  | SetWorktreePathEffect;

export type Detection<
  I extends DetectorIntent,
  K extends HookEventKind,
> = I extends "observe"
  ? undefined
  : I extends "advise"
    ? AdvisoryEffect | undefined
    : HookEffect | undefined;

export interface DetectorDefinition<
  K extends HookEventKind = HookEventKind,
  I extends DetectorIntent = DetectorIntent,
> {
  readonly id: string;
  readonly intent: I;
  readonly on: K;
  readonly failure?: I extends "observe" ? never : FailureMode;
  readonly detect: (context: {
    readonly event: HookEvent<K>;
    readonly signal: AbortSignal;
  }) => Detection<I, K> | Promise<Detection<I, K>>;
}

export type Detector<
  K extends HookEventKind = HookEventKind,
  I extends DetectorIntent = DetectorIntent,
> = Readonly<DetectorDefinition<K, I>>;

export interface ContextProviderDefinition<
  K extends HookEventKind = HookEventKind,
> {
  readonly id: string;
  readonly on: K;
  readonly delivery?: "always" | "once-per-session";
  readonly provide: (context: {
    readonly event: HookEvent<K>;
    readonly signal: AbortSignal;
  }) => AddContextEffect | undefined | Promise<AddContextEffect | undefined>;
}

export type ContextProvider<
  K extends HookEventKind = HookEventKind,
> = Readonly<ContextProviderDefinition<K>>;

export interface NativeResponse {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}
