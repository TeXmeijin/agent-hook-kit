import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { afterAll, beforeAll, expect, it } from "vitest";

const projectRoot = resolve(import.meta.dirname, "..");
const cliPath = join(projectRoot, "dist", "cli.js");
const packageEntry = pathToFileURL(
  join(projectRoot, "dist", "index.js"),
).href;
const packageTestkitEntry = pathToFileURL(
  join(projectRoot, "dist", "testkit", "index.js"),
).href;
let temporaryDirectory: string;

const oncePerSessionContext =
  "For long responses with multiple topics, use descriptive section headings.";

it("CLIのtest EntrypointがHook test moduleを自動読込して一括実行する", async () => {
  const testDirectory = join(
    temporaryDirectory,
    ".claude",
    "hooks",
    "example-hooks",
    "tests",
  );
  await mkdir(testDirectory, { recursive: true });
  await writeFile(join(testDirectory, "a-first.hook.test.mjs"), `
    import { defineHookTest } from ${JSON.stringify(packageTestkitEntry)};
    export default defineHookTest({
      name: "first Hook contract",
      run() {},
    });
  `, "utf8");
  await writeFile(join(testDirectory, "b-second.hook.test.mjs"), `
    import { defineHookTest } from ${JSON.stringify(packageTestkitEntry)};
    export default defineHookTest({
      name: "second Hook contract",
      async run() {},
    });
  `, "utf8");
  await writeFile(
    join(testDirectory, "README.md"),
    "This file is not a Hook test.",
    "utf8",
  );

  const result = spawnSync(process.execPath, [
    cliPath,
    "test",
  ], {
    cwd: temporaryDirectory,
    encoding: "utf8",
  });

  expect({
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  }).toEqual({
    status: 0,
    stdout: [
      "PASS first Hook contract",
      "PASS second Hook contract",
      "2 passed, 0 failed",
      "",
    ].join("\n"),
    stderr: "",
  });
});

it("CLIのtest Entrypointが失敗したHook testを終了codeへ反映する", async () => {
  const testDirectory = join(temporaryDirectory, "failing-hook-tests");
  await mkdir(testDirectory, { recursive: true });
  await writeFile(join(testDirectory, "failure.hook.test.mjs"), `
    import { defineHookTest } from ${JSON.stringify(packageTestkitEntry)};
    export default defineHookTest({
      name: "failing Hook contract",
      run() {
        throw new Error("expected failure");
      },
    });
  `, "utf8");

  const result = spawnSync(process.execPath, [
    cliPath,
    "test",
    "--tests",
    testDirectory,
  ], {
    cwd: temporaryDirectory,
    encoding: "utf8",
  });

  expect(result.status).toBe(1);
  expect(result.stdout).toBe("0 passed, 1 failed\n");
  expect(result.stderr).toContain("FAIL failing Hook contract: expected failure");
});

beforeAll(async () => {
  execFileSync("pnpm", ["build"], {
    cwd: projectRoot,
    stdio: "pipe",
  });
  temporaryDirectory = await mkdtemp(
    join(tmpdir(), "agent-hook-kit-cli-"),
  );
});

afterAll(async () => {
  await rm(temporaryDirectory, { recursive: true, force: true });
});

it("CLIがCodex stdinを共通Detectorへ通してnative deny JSONを返す", async () => {
  const configPath = join(temporaryDirectory, "agent-hooks.config.ts");
  await writeFile(configPath, `
    import {
      defineDetector,
      defineHooks,
      deny,
    } from ${JSON.stringify(packageEntry)};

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

    export default defineHooks({ detectors: [protectPricing] });
  `, "utf8");

  const patch = [
    "*** Begin Patch",
    "*** Update File: src/config/pricing.ts",
    "@@",
    "-price: 1000",
    "+price: 1200",
    "*** End Patch",
  ].join("\n");
  const invocation = JSON.stringify({
    session_id: "session-cli",
    transcript_path: "/tmp/transcript.jsonl",
    cwd: "/workspace/sample-project",
    hook_event_name: "PreToolUse",
    turn_id: "turn-cli",
    tool_name: "apply_patch",
    tool_use_id: "tool-cli",
    tool_input: { command: patch },
  });

  const result = spawnSync(process.execPath, [
    cliPath,
    "run",
    "--runtime",
    "codex",
    "--config",
    configPath,
  ], {
    cwd: temporaryDirectory,
    encoding: "utf8",
    input: invocation,
  });

  expect({
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  }).toEqual({
    status: 0,
    stdout: `${JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: "課金設定の変更は明示的な確認が必要です",
      },
    })}\n`,
    stderr: "",
  });
});

it("once-per-sessionのContextProviderは別CLI processでも同じsessionへ一度だけ文脈を追加する", async () => {
  const configPath = join(temporaryDirectory, "once-per-session.config.ts");
  await writeFile(configPath, `
    import {
      addContext,
      defineContextProvider,
      defineHooks,
    } from ${JSON.stringify(packageEntry)};

    const context = defineContextProvider({
      id: "example.session-onboarding",
      on: "user.prompt.submit",
      delivery: "once-per-session",
      provide() {
        return addContext("このsessionで一度だけ追加する文脈");
      },
    });

    export default defineHooks({ contextProviders: [context] });
  `, "utf8");

  const invocation = JSON.stringify({
    session_id: "session-cli-once",
    transcript_path: "/tmp/once-transcript.jsonl",
    cwd: "/workspace",
    permission_mode: "default",
    hook_event_name: "UserPromptSubmit",
    prompt: "続けて",
  });
  const environment = {
    ...process.env,
    AGENT_HOOK_KIT_STATE_DIR: join(temporaryDirectory, "framework-state"),
  };
  const invoke = () => spawnSync(process.execPath, [
    cliPath,
    "run",
    "--runtime",
    "claude",
    "--config",
    configPath,
  ], {
    cwd: temporaryDirectory,
    encoding: "utf8",
    env: environment,
    input: invocation,
  });

  const first = invoke();
  const second = invoke();
  const anotherSession = spawnSync(process.execPath, [
    cliPath,
    "run",
    "--runtime",
    "claude",
    "--config",
    configPath,
  ], {
    cwd: temporaryDirectory,
    encoding: "utf8",
    env: environment,
    input: invocation.replace("session-cli-once", "session-cli-another"),
  });

  expect(first.stdout).toContain("このsessionで一度だけ追加する文脈");
  expect(second.stdout).toBe("");
  expect(anotherSession.stdout).toContain("このsessionで一度だけ追加する文脈");
});

it("CLIがdirectory内のHook Moduleをfilename順に自動読込する", async () => {
  const moduleDirectory = join(temporaryDirectory, "hook-modules");
  await mkdir(moduleDirectory, { recursive: true });
  const configPath = join(temporaryDirectory, "autoload.config.ts");
  await writeFile(configPath, `
    import {
      defineHooks,
      loadHookModules,
    } from ${JSON.stringify(packageEntry)};

    const modules = await loadHookModules(
      new URL("./hook-modules/", import.meta.url),
    );

    export default defineHooks({ modules });
  `, "utf8");
  await writeFile(join(moduleDirectory, "protect-pricing.hook.mjs"), `
    import {
      defineDetector,
      defineHookModule,
      deny,
    } from ${JSON.stringify(packageEntry)};

    export default defineHookModule({
      detectors: [
        defineDetector({
          id: "example.protect-pricing",
          intent: "enforce",
          on: "tool.before",
          detect({ event }) {
            if (event.data.tool.kind !== "file.mutation") return;
            return event.data.tool.changes.some(
              ({ path }) => path === "src/config/pricing.ts",
            ) ? deny("Pricing changes require review") : undefined;
          },
        }),
      ],
    });
  `, "utf8");
  await writeFile(
    join(moduleDirectory, "README.md"),
    "This file is not a Hook Module.",
    "utf8",
  );

  const result = spawnSync(process.execPath, [
    cliPath,
    "run",
    "--runtime",
    "codex",
    "--config",
    configPath,
  ], {
    cwd: temporaryDirectory,
    encoding: "utf8",
    input: JSON.stringify({
      session_id: "autoload-session",
      transcript_path: "/tmp/autoload.jsonl",
      cwd: "/workspace",
      hook_event_name: "PreToolUse",
      turn_id: "autoload-turn",
      tool_name: "apply_patch",
      tool_use_id: "autoload-tool",
      tool_input: {
        command: [
          "*** Begin Patch",
          "*** Update File: src/config/pricing.ts",
          "@@",
          "-price: 1000",
          "+price: 1200",
          "*** End Patch",
        ].join("\n"),
      },
    }),
  });

  expect({
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  }).toEqual({
    status: 0,
    stdout: `${JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: "Pricing changes require review",
      },
    })}\n`,
    stderr: "",
  });
});

it("CLIが入力不一致のcontent-safeな診断を指定したerror logへ追記する", async () => {
  const configPath = join(temporaryDirectory, "error-log.config.ts");
  const errorLogPath = join(temporaryDirectory, "logs", "errors.jsonl");
  await writeFile(configPath, `
    import { defineHooks } from ${JSON.stringify(packageEntry)};
    export default defineHooks({});
  `, "utf8");

  const result = spawnSync(process.execPath, [
    cliPath,
    "run",
    "--runtime",
    "codex",
    "--config",
    configPath,
    "--error-log",
    errorLogPath,
  ], {
    cwd: temporaryDirectory,
    encoding: "utf8",
    input: JSON.stringify({
      hook_event_name: "UserPromptSubmit",
      prompt: "This content must not be written to the error log",
    }),
  });

  const entries = (await readFile(errorLogPath, "utf8"))
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as unknown);

  expect({
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  }).toEqual({ status: 0, stdout: "", stderr: "" });
  expect(entries).toEqual([
    {
      timestamp: expect.any(String),
      kind: "adapter-error",
      runtime: "codex",
      nativeEvent: "UserPromptSubmit",
      errorType: "TypeError",
      failure: "open",
    },
  ]);
  expect(JSON.stringify(entries)).not.toContain("This content must not");
});

it("CLIが設定読込前後のfatal errorも指定したerror logへ追記する", async () => {
  const configPath = join(temporaryDirectory, "broken.config.mjs");
  const errorLogPath = join(temporaryDirectory, "fatal-logs", "errors.jsonl");
  await writeFile(
    configPath,
    'throw new Error("private configuration details");',
    "utf8",
  );

  const result = spawnSync(process.execPath, [
    cliPath,
    "run",
    "--runtime",
    "claude",
    "--config",
    configPath,
    "--error-log",
    errorLogPath,
  ], {
    cwd: temporaryDirectory,
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
  });
  const entries = (await readFile(errorLogPath, "utf8"))
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as unknown);

  expect(result.status).toBe(1);
  expect(result.stderr).toBe("Agent Hook Kit failed: Error\n");
  expect(entries).toEqual([
    {
      timestamp: expect.any(String),
      kind: "cli-error",
      runtime: "claude",
      errorType: "Error",
    },
  ]);
  expect(JSON.stringify(entries)).not.toContain("private configuration");
});

it.each([
  {
    runtime: "claude" as const,
    payload: {
      session_id: "session-cli-claude-prompt",
      transcript_path: "/tmp/claude-transcript.jsonl",
      cwd: "/workspace",
      permission_mode: "default",
      hook_event_name: "UserPromptSubmit",
      prompt: "実装結果を説明して",
    },
  },
  {
    runtime: "codex" as const,
    payload: {
      session_id: "session-cli-codex-prompt",
      transcript_path: "/tmp/codex-transcript.jsonl",
      cwd: "/workspace",
      permission_mode: "default",
      hook_event_name: "UserPromptSubmit",
      model: "gpt-5.6-codex",
      turn_id: "turn-cli-codex-prompt",
      prompt: "実装結果を説明して",
    },
  },
])("CLIが$runtime UserPromptSubmitへ文脈をセッション中一度だけ注入する", ({
  runtime,
  payload,
}) => {
  const configPath = join(
    projectRoot,
    "examples",
    "once-per-session.config.ts",
  );
  const result = spawnSync(process.execPath, [
    cliPath,
    "run",
    "--runtime",
    runtime,
    "--config",
    configPath,
  ], {
    cwd: temporaryDirectory,
    encoding: "utf8",
    env: {
      ...process.env,
      AGENT_HOOK_KIT_STATE_DIR: join(
        temporaryDirectory,
        `once-per-session-${runtime}`,
      ),
    },
    input: JSON.stringify(payload),
  });

  expect({
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  }).toEqual({
    status: 0,
    stdout: `${JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "UserPromptSubmit",
        additionalContext: oncePerSessionContext,
      },
    })}\n`,
    stderr: "",
  });

  const repeated = spawnSync(process.execPath, [
    cliPath,
    "run",
    "--runtime",
    runtime,
    "--config",
    configPath,
  ], {
    cwd: temporaryDirectory,
    encoding: "utf8",
    env: {
      ...process.env,
      AGENT_HOOK_KIT_STATE_DIR: join(
        temporaryDirectory,
        `once-per-session-${runtime}`,
      ),
    },
    input: JSON.stringify(payload),
  });

  expect({
    status: repeated.status,
    stdout: repeated.stdout,
    stderr: repeated.stderr,
  }).toEqual({
    status: 0,
    stdout: "",
    stderr: "",
  });

});
