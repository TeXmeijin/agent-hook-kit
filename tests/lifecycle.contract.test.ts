import { describe, expect, it } from "vitest";

import {
  continueAgent,
  defineDetector,
  defineHooks,
  warn,
} from "../src/index.js";
import { createHookTestkit } from "../src/testkit/index.js";

describe("lifecycle contracts", () => {
  it("renders SessionStart warnings as additionalContext", async () => {
    const detector = defineDetector({
      id: "test.session-start",
      intent: "advise",
      on: "session.start",
      detect: () => warn("Workspace warning"),
    });
    const result = await createHookTestkit(defineHooks({ detectors: [detector] })).run({
      runtime: "codex",
      nativeEvent: "SessionStart",
      payload: {
        session_id: "s",
        transcript_path: "/tmp/t.jsonl",
        cwd: "/workspace",
        hook_event_name: "SessionStart",
        source: "startup",
      },
    });

    expect(result.event?.kind).toBe("session.start");
    expect(JSON.parse(result.rendered.stdout)).toEqual({
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: "Workspace warning",
      },
    });
  });

  it("renders Stop continuation for Claude and Codex", async () => {
    const detector = defineDetector({
      id: "test.stop",
      intent: "enforce",
      on: "agent.stop",
      detect: () => continueAgent("Return to the original branch"),
    });
    const hooks = createHookTestkit(defineHooks({ detectors: [detector] }));

    for (const runtime of ["claude", "codex"] as const) {
      const result = await hooks.run({
        runtime,
        nativeEvent: "Stop",
        payload: {
          session_id: "s",
          transcript_path: "/tmp/t.jsonl",
          cwd: "/workspace",
          hook_event_name: "Stop",
          stop_hook_active: false,
          last_assistant_message: "Done",
        },
      });
      expect(JSON.parse(result.rendered.stdout)).toEqual({
        decision: "block",
        reason: "Return to the original branch",
      });
    }
  });
});
