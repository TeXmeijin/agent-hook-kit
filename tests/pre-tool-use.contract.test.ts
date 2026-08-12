import { describe, expect, it } from "vitest";

import {
  defineDetector,
  defineHooks,
  deny,
  type HookEvent,
  warn,
} from "../src/index.js";
import {
  createHookTestkit,
  fixtures,
} from "../src/testkit/index.js";

describe("PreToolUse contract", () => {
  it("decodes Claude MultiEdit as one typed file mutation", async () => {
    const seenPaths: string[] = [];
    const detector = defineDetector({
      id: "test.claude-multi-edit",
      intent: "observe",
      on: "tool.before",
      detect({ event }) {
        if (event.data.tool.kind === "file.mutation") {
          seenPaths.push(...event.data.tool.changes.map(({ path }) => path));
        }
        return undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({ detectors: [detector] }));

    await hooks.run({
      runtime: "claude",
      payload: {
        session_id: "fixture-session",
        transcript_path: "/tmp/claude.jsonl",
        cwd: "/workspace",
        hook_event_name: "PreToolUse",
        tool_name: "MultiEdit",
        tool_use_id: "fixture-tool",
        tool_input: {
          file_path: "src/example.ts",
          edits: [{ old_string: "old", new_string: "new" }],
        },
      },
    });

    expect(seenPaths).toEqual(["src/example.ts"]);
  });

  it("runtime判別でsourceの固有fieldが型安全に絞り込まれる", () => {
    const readInvocationId = (event: HookEvent<"tool.before">): string => {
      if (event.runtime === "codex") {
        return event.source.turnId;
      }

      return event.source.toolUseId;
    };

    expect(readInvocationId).toBeTypeOf("function");
  });

  it("Claude Bashを共通shell eventとしてDetectorへ渡す", async () => {
    const blockDestructiveShell = defineDetector({
      id: "sample-project.block-destructive-shell",
      intent: "enforce",
      on: "tool.before",

      detect({ event }) {
        return event.data.tool.kind === "shell"
          && event.data.tool.command === "pnpm build"
          ? deny("build command requires explicit confirmation")
          : undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({
      detectors: [blockDestructiveShell],
    }));

    const result = await hooks.run({
      runtime: "claude",
      payload: {
        session_id: "session-claude-bash",
        transcript_path: "/tmp/transcript.jsonl",
        cwd: "/workspace/sample-project",
        hook_event_name: "PreToolUse",
        tool_name: "Bash",
        tool_use_id: "tool-claude-bash",
        tool_input: {
          command: "pnpm build",
        },
      },
    });

    expect(result.event).toMatchObject({
      kind: "tool.before",
      runtime: "claude",
      data: {
        tool: {
          kind: "shell",
          command: "pnpm build",
        },
      },
      source: {
        runtime: "claude",
        event: "PreToolUse",
        toolName: "Bash",
        toolUseId: "tool-claude-bash",
      },
    });
    expect(result.effects).toEqual([
      {
        kind: "deny-tool",
        reason: "build command requires explicit confirmation",
      },
    ]);
  });

  it("Codex Bashを同じ共通shell eventとしてDetectorへ渡す", async () => {
    const warnProtectedBranchPush = defineDetector({
      id: "sample-project.warn-protected-branch-push",
      intent: "advise",
      on: "tool.before",

      detect({ event }) {
        return event.data.tool.kind === "shell"
          && event.data.tool.command === "git push origin develop"
          ? warn("protected branch push requires review")
          : undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({
      detectors: [warnProtectedBranchPush],
    }));

    const result = await hooks.run({
      runtime: "codex",
      payload: {
        session_id: "session-codex-bash",
        transcript_path: "/tmp/transcript.jsonl",
        cwd: "/workspace/sample-project",
        hook_event_name: "PreToolUse",
        model: "gpt-5.6-codex",
        turn_id: "turn-codex-bash",
        tool_name: "Bash",
        tool_use_id: "tool-codex-bash",
        tool_input: {
          command: "git push origin develop",
        },
      },
    });

    expect(result.event).toMatchObject({
      kind: "tool.before",
      runtime: "codex",
      data: {
        tool: {
          kind: "shell",
          command: "git push origin develop",
        },
      },
      source: {
        runtime: "codex",
        event: "PreToolUse",
        turnId: "turn-codex-bash",
        toolName: "Bash",
        toolUseId: "tool-codex-bash",
      },
    });
    expect(result.effects).toEqual([
      {
        kind: "warn",
        message: "protected branch push requires review",
      },
    ]);
  });

  it("Claude Editによる保護対象ファイルの変更を拒否する", async () => {
    const protectPricing = defineDetector({
      id: "sample-project.protect-pricing",
      intent: "enforce",
      on: "tool.before",

      detect({ event }) {
        if (event.data.tool.kind !== "file.mutation") return;

        const touchesPricing = event.data.tool.changes.some(
          ({ path }) => path === "src/config/pricing.ts",
        );

        return touchesPricing
          ? deny("課金設定の変更は明示的な確認が必要です")
          : undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({
      detectors: [protectPricing],
    }));

    const result = await hooks.run({
      runtime: "claude",
      payload: {
        session_id: "session-1",
        transcript_path: "/tmp/transcript.jsonl",
        cwd: "/workspace/sample-project",
        hook_event_name: "PreToolUse",
        tool_name: "Edit",
        tool_use_id: "tool-1",
        tool_input: {
          file_path: "src/config/pricing.ts",
          old_string: "price: 1000",
          new_string: "price: 1200",
          replace_all: false,
        },
      },
    });

    expect(result).toEqual({
      event: {
        schemaVersion: 1,
        id: "tool-1",
        kind: "tool.before",
        runtime: "claude",
        cwd: "/workspace/sample-project",
        sessionId: "session-1",
        data: {
          tool: {
            kind: "file.mutation",
            changes: [
              {
                path: "src/config/pricing.ts",
                operation: "update",
                representation: {
                  kind: "edit",
                  oldText: "price: 1000",
                  newText: "price: 1200",
                  replaceAll: false,
                },
              },
            ],
          },
        },
        source: {
          runtime: "claude",
          event: "PreToolUse",
          toolName: "Edit",
          toolUseId: "tool-1",
        },
      },
      effects: [
        {
          kind: "deny-tool",
          reason: "課金設定の変更は明示的な確認が必要です",
        },
      ],
      rendered: {
        exitCode: 0,
        stdout: `${JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason: "課金設定の変更は明示的な確認が必要です",
          },
        })}\n`,
        stderr: "",
      },
    });
  });

  it("Codex apply_patchによる保護対象ファイルの変更を拒否する", async () => {
    const protectPricing = defineDetector({
      id: "sample-project.protect-pricing",
      intent: "enforce",
      on: "tool.before",

      detect({ event }) {
        if (event.data.tool.kind !== "file.mutation") return;

        return event.data.tool.changes.some(
          ({ path }) => path === "src/config/pricing.ts",
        )
          ? deny("課金設定の変更は明示的な確認が必要です")
          : undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({
      detectors: [protectPricing],
    }));
    const patch = [
      "*** Begin Patch",
      "*** Update File: src/config/pricing.ts",
      "@@",
      "-price: 1000",
      "+price: 1200",
      "*** End Patch",
    ].join("\n");

    const result = await hooks.run({
      runtime: "codex",
      payload: {
        session_id: "session-2",
        transcript_path: "/tmp/transcript.jsonl",
        cwd: "/workspace/sample-project",
        hook_event_name: "PreToolUse",
        model: "gpt-5.6-codex",
        turn_id: "turn-1",
        tool_name: "apply_patch",
        tool_use_id: "tool-2",
        tool_input: {
          command: patch,
        },
      },
    });

    expect(result).toEqual({
      event: {
        schemaVersion: 1,
        id: "tool-2",
        kind: "tool.before",
        runtime: "codex",
        cwd: "/workspace/sample-project",
        sessionId: "session-2",
        data: {
          tool: {
            kind: "file.mutation",
            changes: [
              {
                path: "src/config/pricing.ts",
                operation: "update",
                representation: {
                  kind: "patch",
                  patch,
                },
              },
            ],
          },
        },
        source: {
          runtime: "codex",
          event: "PreToolUse",
          turnId: "turn-1",
          toolName: "apply_patch",
          toolUseId: "tool-2",
        },
      },
      effects: [
        {
          kind: "deny-tool",
          reason: "課金設定の変更は明示的な確認が必要です",
        },
      ],
      rendered: {
        exitCode: 0,
        stdout: `${JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason: "課金設定の変更は明示的な確認が必要です",
          },
        })}\n`,
        stderr: "",
      },
    });
  });

  it("Claude Writeによる注意対象ファイルの変更を警告する", async () => {
    const warnBrandLabels = defineDetector({
      id: "sample-project.warn-brand-labels",
      intent: "advise",
      on: "tool.before",

      detect({ event }) {
        if (event.data.tool.kind !== "file.mutation") return;

        return event.data.tool.changes.some(
          ({ path }) => path === "src/config/brand/labels.ts",
        )
          ? warn("ブランド表示はJP/Global双方を確認してください")
          : undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({
      detectors: [warnBrandLabels],
    }));

    const result = await hooks.run({
      runtime: "claude",
      payload: {
        session_id: "session-3",
        transcript_path: "/tmp/transcript.jsonl",
        cwd: "/workspace/sample-project",
        hook_event_name: "PreToolUse",
        tool_name: "Write",
        tool_use_id: "tool-3",
        tool_input: {
          file_path: "src/config/brand/labels.ts",
          content: "export const label = 'テスト';",
        },
      },
    });

    expect(result).toEqual({
      event: {
        schemaVersion: 1,
        id: "tool-3",
        kind: "tool.before",
        runtime: "claude",
        cwd: "/workspace/sample-project",
        sessionId: "session-3",
        data: {
          tool: {
            kind: "file.mutation",
            changes: [
              {
                path: "src/config/brand/labels.ts",
                operation: "unknown",
                representation: {
                  kind: "replacement",
                  content: "export const label = 'テスト';",
                },
              },
            ],
          },
        },
        source: {
          runtime: "claude",
          event: "PreToolUse",
          toolName: "Write",
          toolUseId: "tool-3",
        },
      },
      effects: [
        {
          kind: "warn",
          message: "ブランド表示はJP/Global双方を確認してください",
        },
      ],
      rendered: {
        exitCode: 0,
        stdout: `${JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            additionalContext: "ブランド表示はJP/Global双方を確認してください",
          },
        })}\n`,
        stderr: "",
      },
    });
  });

  it("同じ警告DetectorがCodex apply_patchでもモデル文脈を返す", async () => {
    const warnBrandLabels = defineDetector({
      id: "sample-project.warn-brand-labels",
      intent: "advise",
      on: "tool.before",

      detect({ event }) {
        if (event.data.tool.kind !== "file.mutation") return;

        return event.data.tool.changes.some(
          ({ path }) => path === "src/config/brand/labels.ts",
        )
          ? warn("ブランド表示はJP/Global双方を確認してください")
          : undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({
      detectors: [warnBrandLabels],
    }));

    const result = await hooks.run(fixtures.codex.preToolUse.applyPatch({
      patch: [
        "*** Begin Patch",
        "*** Update File: src/config/brand/labels.ts",
        "@@",
        "-export const label = '旧';",
        "+export const label = '新';",
        "*** End Patch",
      ].join("\n"),
    }));

    expect(result.effects).toEqual([
      {
        kind: "warn",
        message: "ブランド表示はJP/Global双方を確認してください",
      },
    ]);
    expect(result.rendered).toEqual({
      exitCode: 0,
      stdout: `${JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          additionalContext: "ブランド表示はJP/Global双方を確認してください",
        },
      })}\n`,
      stderr: "",
    });
  });

  it("Codexの複数ファイルpatchに保護対象が含まれれば拒否する", async () => {
    const protectPricing = defineDetector({
      id: "sample-project.protect-pricing",
      intent: "enforce",
      on: "tool.before",

      detect({ event }) {
        if (event.data.tool.kind !== "file.mutation") return;

        return event.data.tool.changes.some(
          ({ path }) => path === "src/config/pricing.ts",
        )
          ? deny("課金設定の変更は明示的な確認が必要です")
          : undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({
      detectors: [protectPricing],
    }));
    const patch = [
      "*** Begin Patch",
      "*** Update File: src/components/Price.tsx",
      "@@",
      "-const suffix = '円';",
      "+const suffix = '円（税込）';",
      "*** Update File: src/config/pricing.ts",
      "@@",
      "-price: 1000",
      "+price: 1200",
      "*** End Patch",
    ].join("\n");

    const result = await hooks.run(fixtures.codex.preToolUse.applyPatch({
      patch,
      sessionId: "session-4",
      turnId: "turn-4",
      toolUseId: "tool-4",
      cwd: "/workspace/sample-project",
    }));

    expect(result).toMatchObject({
      event: {
        data: {
          tool: {
            kind: "file.mutation",
            changes: [
              {
                path: "src/components/Price.tsx",
                operation: "update",
              },
              {
                path: "src/config/pricing.ts",
                operation: "update",
              },
            ],
          },
        },
      },
      effects: [
        {
          kind: "deny-tool",
          reason: "課金設定の変更は明示的な確認が必要です",
        },
      ],
      rendered: {
        exitCode: 0,
      },
    });
  });

  it("保護対象を含まないCodex patchには判断を返さない", async () => {
    const protectPricing = defineDetector({
      id: "sample-project.protect-pricing",
      intent: "enforce",
      on: "tool.before",

      detect({ event }) {
        if (event.data.tool.kind !== "file.mutation") return;

        return event.data.tool.changes.some(
          ({ path }) => path === "src/config/pricing.ts",
        )
          ? deny("課金設定の変更は明示的な確認が必要です")
          : undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({
      detectors: [protectPricing],
    }));

    const result = await hooks.run(fixtures.codex.preToolUse.applyPatch({
      patch: [
        "*** Begin Patch",
        "*** Update File: src/components/Safe.tsx",
        "@@",
        "-export const safe = 1;",
        "+export const safe = 2;",
        "*** End Patch",
      ].join("\n"),
    }));

    expect(result.effects).toEqual([]);
    expect(result.rendered).toEqual({
      exitCode: 0,
      stdout: "",
      stderr: "",
    });
  });

  it("enforce Detectorの例外は内容を漏らさずfail-closedにする", async () => {
    const crashingDetector = defineDetector({
      id: "security.crashing-detector",
      intent: "enforce",
      on: "tool.before",

      detect() {
        throw new TypeError("sensitive-detail-should-not-leak");
      },
    });
    const hooks = createHookTestkit(defineHooks({
      detectors: [crashingDetector],
    }));

    const result = await hooks.run({
      runtime: "claude",
      payload: {
        session_id: "session-5",
        transcript_path: "/tmp/transcript.jsonl",
        cwd: "/workspace/sample-project",
        hook_event_name: "PreToolUse",
        tool_name: "Edit",
        tool_use_id: "tool-5",
        tool_input: {
          file_path: "src/components/Safe.tsx",
          old_string: "before",
          new_string: "after",
        },
      },
    });

    expect({
      effects: result.effects,
      diagnostics: result.diagnostics,
      rendered: result.rendered,
    }).toEqual({
      effects: [
        {
          kind: "deny-tool",
          reason: "Detector security.crashing-detector failed closed",
        },
      ],
      diagnostics: [
        {
          kind: "detector-error",
          detectorId: "security.crashing-detector",
          errorType: "TypeError",
          failure: "closed",
        },
      ],
      rendered: {
        exitCode: 0,
        stdout: `${JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason:
              "Detector security.crashing-detector failed closed",
          },
        })}\n`,
        stderr: "",
      },
    });
  });

  it("Claudeの個別mappingを持たないtoolをother toolとしてDetectorへ渡す", async () => {
    const detector = defineDetector({
      id: "test.observe-other-tool",
      intent: "observe",
      on: "tool.before",

      detect() {
        return undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({ detectors: [detector] }));

    const result = await hooks.run({
      runtime: "claude",
      payload: {
        session_id: "session-other-claude",
        transcript_path: "/tmp/transcript.jsonl",
        cwd: "/workspace/sample-project",
        hook_event_name: "PreToolUse",
        tool_name: "WebFetch",
        tool_use_id: "tool-other-claude",
        tool_input: {
          url: "https://example.test/spec",
          prompt: "read the spec",
        },
      },
    });

    expect(result.event).toEqual({
      schemaVersion: 1,
      id: "tool-other-claude",
      kind: "tool.before",
      runtime: "claude",
      cwd: "/workspace/sample-project",
      sessionId: "session-other-claude",
      data: {
        tool: {
          kind: "other",
          name: "WebFetch",
          input: {
            url: "https://example.test/spec",
            prompt: "read the spec",
          },
        },
      },
      source: {
        runtime: "claude",
        event: "PreToolUse",
        toolName: "WebFetch",
        toolUseId: "tool-other-claude",
      },
    });
    expect(result.diagnostics ?? []).toEqual([]);
  });

  it("Codexの個別mappingを持たないtoolも同じother toolとして渡す", async () => {
    const detector = defineDetector({
      id: "test.observe-other-tool",
      intent: "observe",
      on: "tool.before",

      detect() {
        return undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({ detectors: [detector] }));

    const result = await hooks.run({
      runtime: "codex",
      payload: {
        session_id: "session-other-codex",
        transcript_path: "/tmp/transcript.jsonl",
        cwd: "/workspace/sample-project",
        hook_event_name: "PreToolUse",
        model: "gpt-5.6-codex",
        turn_id: "turn-other-codex",
        tool_name: "web_search",
        tool_use_id: "tool-other-codex",
        tool_input: {
          query: "agent hook kit",
        },
      },
    });

    expect(result.event).toMatchObject({
      kind: "tool.before",
      runtime: "codex",
      data: {
        tool: {
          kind: "other",
          name: "web_search",
          input: { query: "agent hook kit" },
        },
      },
      source: {
        runtime: "codex",
        event: "PreToolUse",
        turnId: "turn-other-codex",
        toolName: "web_search",
        toolUseId: "tool-other-codex",
      },
    });
    expect(result.diagnostics ?? []).toEqual([]);
  });

  it("Codex payload検証エラーはenforce Detectorがあればfail-closedにする", async () => {
    const protectPricing = defineDetector({
      id: "sample-project.protect-pricing",
      intent: "enforce",
      on: "tool.before",

      detect() {
        return undefined;
      },
    });
    const hooks = createHookTestkit(defineHooks({
      detectors: [protectPricing],
    }));

    const result = await hooks.run({
      runtime: "codex",
      payload: {
        session_id: "session-6",
        transcript_path: "/tmp/transcript.jsonl",
        cwd: "/workspace/sample-project",
        hook_event_name: "PreToolUse",
        turn_id: "turn-6",
        tool_name: "apply_patch",
        tool_use_id: "tool-6",
        tool_input: {
          unexpected: "sensitive-detail-should-not-leak",
        },
      },
    });

    expect(result).toEqual({
      event: null,
      effects: [
        {
          kind: "deny-tool",
          reason: "Hook input validation failed closed",
        },
      ],
      diagnostics: [
        {
          kind: "adapter-error",
          runtime: "codex",
          nativeEvent: "PreToolUse",
          errorType: "TypeError",
          failure: "closed",
        },
      ],
      rendered: {
        exitCode: 0,
        stdout: `${JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason:
              "Hook input validation failed closed",
          },
        })}\n`,
        stderr: "",
      },
    });
  });

});
