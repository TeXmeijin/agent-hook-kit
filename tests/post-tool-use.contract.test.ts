import { describe, expect, it } from "vitest";

import {
  defineDetector,
  defineHooks,
  warn,
} from "../src/index.js";
import { createHookTestkit } from "../src/testkit/index.js";

const warnAfterFileMutation = defineDetector({
  id: "test.warn-after-file-mutation",
  intent: "advise",
  on: "tool.after",

  detect({ event }) {
    if (event.data.tool.kind !== "file.mutation") return;

    return warn(`Edited: ${event.data.tool.changes[0]?.path}`);
  },
});

describe("PostToolUse contract", () => {
  it("decodes Claude NotebookEdit as a file mutation", async () => {
    const hooks = createHookTestkit(defineHooks({
      detectors: [warnAfterFileMutation],
    }));

    const result = await hooks.run({
      runtime: "claude",
      nativeEvent: "PostToolUse",
      payload: {
        session_id: "claude-session",
        transcript_path: "/tmp/claude.jsonl",
        cwd: "/workspace",
        hook_event_name: "PostToolUse",
        tool_name: "NotebookEdit",
        tool_use_id: "tool-notebook",
        tool_input: {
          notebook_path: "src/example.ipynb",
          cell_id: "cell-1",
          new_source: "print('updated')",
        },
        tool_response: { success: true },
      },
    });

    expect(result.effects).toEqual([{
      kind: "warn",
      message: "Edited: src/example.ipynb",
    }]);
  });

  it("decodes Claude Write and returns native additionalContext", async () => {
    const hooks = createHookTestkit(defineHooks({
      detectors: [warnAfterFileMutation],
    }));

    const result = await hooks.run({
      runtime: "claude",
      nativeEvent: "PostToolUse",
      payload: {
        session_id: "claude-session",
        transcript_path: "/tmp/claude.jsonl",
        cwd: "/workspace",
        hook_event_name: "PostToolUse",
        tool_name: "Write",
        tool_use_id: "tool-1",
        tool_input: {
          file_path: "src/example.ts",
          content: "export const value = 1;",
        },
        tool_response: { success: true },
      },
    });

    expect(result.event?.kind).toBe("tool.after");
    expect(result.effects).toEqual([{
      kind: "warn",
      message: "Edited: src/example.ts",
    }]);
    expect(JSON.parse(result.rendered.stdout)).toEqual({
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: "Edited: src/example.ts",
      },
    });
  });

  it("decodes Codex apply_patch through the same Detector", async () => {
    const hooks = createHookTestkit(defineHooks({
      detectors: [warnAfterFileMutation],
    }));

    const result = await hooks.run({
      runtime: "codex",
      nativeEvent: "PostToolUse",
      payload: {
        session_id: "codex-session",
        transcript_path: "/tmp/codex.jsonl",
        cwd: "/workspace",
        hook_event_name: "PostToolUse",
        turn_id: "turn-1",
        tool_name: "apply_patch",
        tool_use_id: "tool-1",
        tool_input: {
          command: [
            "*** Begin Patch",
            "*** Update File: global-app/src/example.ts",
            "@@",
            "-export const value = 1;",
            "+export const value = 2;",
            "*** End Patch",
          ].join("\n"),
        },
        tool_response: { output: "Done!" },
      },
    });

    expect(result.event?.kind).toBe("tool.after");
    expect(result.effects).toEqual([{
      kind: "warn",
      message: "Edited: global-app/src/example.ts",
    }]);
    expect(JSON.parse(result.rendered.stdout)).toEqual({
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: "Edited: global-app/src/example.ts",
      },
    });
  });
});
