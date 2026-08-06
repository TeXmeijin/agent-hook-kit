import assert from "node:assert/strict";

import {
  createHookTestkit,
  defineHookTest,
} from "agent-hook-kit/testkit";

import program from "../agent-hooks.config.ts";

const hook = createHookTestkit(program);

export default defineHookTest({
  name: "protect package-lock.json",

  async run() {
    const result = await hook.run({
      runtime: "codex",
      payload: {
        session_id: "example-test",
        transcript_path: "/tmp/transcript.jsonl",
        cwd: process.cwd(),
        hook_event_name: "PreToolUse",
        turn_id: "turn",
        tool_name: "apply_patch",
        tool_use_id: "patch",
        tool_input: {
          command: [
            "*** Begin Patch",
            "*** Update File: package-lock.json",
            "@@",
            "-before",
            "+after",
            "*** End Patch",
          ].join("\n"),
        },
      },
    });

    assert.equal(result.effects[0]?.kind, "deny-tool");
  },
});
