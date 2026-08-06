import { describe, expect, it } from "vitest";

import {
  defineDetector,
  defineHooks,
  setWorktreePath,
} from "../src/index.js";
import { createHookTestkit } from "../src/testkit/index.js";

describe("Claude Code worktree lifecycle contract", () => {
  it("WorktreeCreateを型付きeventへ変換し、作成先pathを返す", async () => {
    const createWorktree = defineDetector({
      id: "test.create-worktree",
      intent: "enforce",
      on: "worktree.create",
      detect({ event }) {
        return setWorktreePath(
          `${event.cwd}/.claude/worktrees/${event.data.name}`,
        );
      },
    });
    const hooks = createHookTestkit(defineHooks({
      detectors: [createWorktree],
    }));

    const result = await hooks.run({
      runtime: "claude",
      nativeEvent: "WorktreeCreate",
      payload: {
        session_id: "session-worktree-create",
        transcript_path: "/tmp/claude.jsonl",
        cwd: "/workspace/example-project",
        permission_mode: "default",
        hook_event_name: "WorktreeCreate",
        name: "bold-oak-a3f2",
      },
    });

    expect(result.event).toEqual({
      schemaVersion: 1,
      kind: "worktree.create",
      runtime: "claude",
      cwd: "/workspace/example-project",
      sessionId: "session-worktree-create",
      data: { name: "bold-oak-a3f2" },
      source: {
        runtime: "claude",
        event: "WorktreeCreate",
        permissionMode: "default",
      },
    });
    expect(result.rendered).toEqual({
      exitCode: 0,
      stdout: "/workspace/example-project/.claude/worktrees/bold-oak-a3f2\n",
      stderr: "",
    });
  });

  it("WorktreeRemoveを型付きeventへ変換してcleanup処理へ渡す", async () => {
    const seenPaths: string[] = [];
    const removeWorktree = defineDetector({
      id: "test.remove-worktree",
      intent: "observe",
      on: "worktree.remove",
      detect({ event }) {
        seenPaths.push(event.data.path);
        return undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({
      detectors: [removeWorktree],
    }));

    const result = await hooks.run({
      runtime: "claude",
      nativeEvent: "WorktreeRemove",
      payload: {
        session_id: "session-worktree-remove",
        transcript_path: "/tmp/claude.jsonl",
        cwd: "/workspace/example-project",
        hook_event_name: "WorktreeRemove",
        worktree_path: "/workspace/example-project/.claude/worktrees/bold-oak-a3f2",
      },
    });

    expect(seenPaths).toEqual([
      "/workspace/example-project/.claude/worktrees/bold-oak-a3f2",
    ]);
    expect(result.event).toMatchObject({
      kind: "worktree.remove",
      runtime: "claude",
      data: {
        path: "/workspace/example-project/.claude/worktrees/bold-oak-a3f2",
      },
      source: {
        runtime: "claude",
        event: "WorktreeRemove",
      },
    });
    expect(result.rendered).toEqual({
      exitCode: 0,
      stdout: "",
      stderr: "",
    });
  });
});
