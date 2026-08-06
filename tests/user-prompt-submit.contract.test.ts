import { describe, expect, it } from "vitest";

import {
  addContext,
  defineContextProvider,
  defineHooks,
} from "../src/index.js";
import {
  createHookTestkit,
  fixtures,
} from "../src/testkit/index.js";

describe("UserPromptSubmit contract", () => {
  it("ClaudeのユーザープロンプトへContextProviderの文脈を追加する", async () => {
    const writingRules = defineContextProvider({
      id: "project.writing-rules",
      on: "user.prompt.submit",

      provide({ event }) {
        return event.data.prompt.length > 0
          ? addContext("見出しには対象が分かる名前と階層番号を付ける。")
          : undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({
      contextProviders: [writingRules],
    }));

    const result = await hooks.run({
      runtime: "claude",
      nativeEvent: "UserPromptSubmit",
      payload: {
        session_id: "session-claude-prompt",
        transcript_path: "/tmp/claude-transcript.jsonl",
        cwd: "/workspace",
        permission_mode: "default",
        hook_event_name: "UserPromptSubmit",
        prompt: "設計結果を説明して",
      },
    });

    expect(result).toEqual({
      event: {
        schemaVersion: 1,
        kind: "user.prompt.submit",
        runtime: "claude",
        cwd: "/workspace",
        sessionId: "session-claude-prompt",
        data: {
          prompt: "設計結果を説明して",
        },
        source: {
          runtime: "claude",
          event: "UserPromptSubmit",
          permissionMode: "default",
        },
      },
      effects: [
        {
          kind: "add-context",
          context: "見出しには対象が分かる名前と階層番号を付ける。",
        },
      ],
      rendered: {
        exitCode: 0,
        stdout: `${JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "UserPromptSubmit",
            additionalContext: "見出しには対象が分かる名前と階層番号を付ける。",
          },
        })}\n`,
        stderr: "",
      },
    });
  });

  it("Codex固有fieldを保ったまま同じContextProviderの文脈を追加する", async () => {
    const writingRules = defineContextProvider({
      id: "project.writing-rules",
      on: "user.prompt.submit",

      provide() {
        return addContext("一般的な表記か原語を使う。");
      },
    });
    const hooks = createHookTestkit(defineHooks({
      contextProviders: [writingRules],
    }));

    const result = await hooks.run(fixtures.codex.userPromptSubmit({
      prompt: "設計結果を説明して",
      turnId: "turn-codex-prompt",
      model: "gpt-5.6-codex",
    }));

    expect(result.event).toMatchObject({
      kind: "user.prompt.submit",
      runtime: "codex",
      source: {
        runtime: "codex",
        event: "UserPromptSubmit",
        turnId: "turn-codex-prompt",
        model: "gpt-5.6-codex",
      },
    });
    expect(result.effects).toEqual([
      {
        kind: "add-context",
        context: "一般的な表記か原語を使う。",
      },
    ]);
    expect(result.rendered).toEqual({
      exitCode: 0,
      stdout: `${JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "UserPromptSubmit",
          additionalContext: "一般的な表記か原語を使う。",
        },
      })}\n`,
      stderr: "",
    });
  });

  it("UserPromptSubmit payloadの検証失敗を正しいnative eventで診断する", async () => {
    const hooks = createHookTestkit(defineHooks({}));

    const result = await hooks.run({
      runtime: "codex",
      nativeEvent: "UserPromptSubmit",
      payload: {
        hook_event_name: "UserPromptSubmit",
      },
    });

    expect(result.diagnostics).toEqual([
      {
        kind: "adapter-error",
        runtime: "codex",
        nativeEvent: "UserPromptSubmit",
        errorType: "TypeError",
        failure: "open",
      },
    ]);
    expect(result.effects).toEqual([]);
    expect(result.rendered).toEqual({
      exitCode: 0,
      stdout: "",
      stderr: "",
    });
  });
});
