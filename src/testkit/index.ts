import {
  evaluateHook,
  type HookEvaluation,
  type HookInvocation,
} from "../kernel.js";
import type { NativeHookEvent } from "../model.js";
import type { HookProgram } from "../program.js";
import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const hookTestDefinition = Symbol("agent-hook-kit.hook-test-definition");
const hookTestFilename = /\.hook\.test\.(?:[cm]?js|[cm]?ts)$/;

export interface HookTest {
  readonly [hookTestDefinition]: HookTestDefinition;
}

interface HookTestDefinition {
  readonly name: string;
  readonly run: () => void | Promise<void>;
}

export function defineHookTest(definition: HookTestDefinition): HookTest {
  return Object.freeze({
    [hookTestDefinition]: Object.freeze({ ...definition }),
  });
}

export async function loadHookTests(
  directory: URL | string,
): Promise<readonly HookTest[]> {
  const directoryPath = directory instanceof URL
    ? fileURLToPath(directory)
    : resolve(directory);
  const entries = await readdir(directoryPath, { withFileTypes: true });
  const filenames = entries
    .filter((entry) => entry.isFile() && hookTestFilename.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  const tests: HookTest[] = [];

  for (const filename of filenames) {
    const imported = await import(
      pathToFileURL(resolve(directoryPath, filename)).href
    ) as { readonly default?: HookTest };
    if (imported.default === undefined) {
      throw new TypeError(`${filename} must default-export a Hook test`);
    }
    getHookTestDefinition(imported.default);
    tests.push(imported.default);
  }

  return Object.freeze(tests);
}

export async function discoverHookTestDirectory(
  projectRoot = process.cwd(),
): Promise<string> {
  const hooksRoot = resolve(projectRoot, ".claude", "hooks");
  let entries;
  try {
    entries = await readdir(hooksRoot, { withFileTypes: true });
  } catch {
    throw new TypeError(`No Hook tests found under ${hooksRoot}`);
  }

  const candidates: string[] = [];
  for (const entry of entries.filter((item) => item.isDirectory())) {
    const testDirectory = resolve(hooksRoot, entry.name, "tests");
    try {
      const testEntries = await readdir(testDirectory, {
        withFileTypes: true,
      });
      if (
        testEntries.some(
          (item) => item.isFile() && hookTestFilename.test(item.name),
        )
      ) {
        candidates.push(testDirectory);
      }
    } catch {
      // A Hook directory does not need to provide a test suite.
    }
  }

  if (candidates.length === 0) {
    throw new TypeError(`No Hook tests found under ${hooksRoot}`);
  }
  if (candidates.length > 1) {
    throw new TypeError(
      "Multiple Hook test directories found; use --tests to select one",
    );
  }
  return candidates[0]!;
}

export function getHookTestDefinition(test: HookTest): HookTestDefinition {
  const definition = test[hookTestDefinition];
  if (definition === undefined) {
    throw new TypeError("Hook test must be created with defineHookTest");
  }
  return definition;
}

export type HookTestInvocation = Omit<HookInvocation, "nativeEvent"> & {
  readonly nativeEvent?: NativeHookEvent;
};

export interface HookTestkit {
  run(invocation: HookTestInvocation): Promise<HookEvaluation>;
}

export function createHookTestkit(program: HookProgram): HookTestkit {
  return Object.freeze({
    run: (invocation: HookTestInvocation) => evaluateHook(program, {
      ...invocation,
      nativeEvent: invocation.nativeEvent ?? "PreToolUse",
    }),
  });
}

export const fixtures = Object.freeze({
  claude: Object.freeze({
    userPromptSubmit(options: {
      readonly prompt: string;
      readonly sessionId?: string;
      readonly cwd?: string;
      readonly permissionMode?: string;
    }): HookTestInvocation {
      return {
        runtime: "claude",
        nativeEvent: "UserPromptSubmit",
        payload: {
          session_id: options.sessionId ?? "fixture-session",
          transcript_path: "/tmp/agent-hook-kit-claude.jsonl",
          cwd: options.cwd ?? "/workspace",
          permission_mode: options.permissionMode ?? "default",
          hook_event_name: "UserPromptSubmit",
          prompt: options.prompt,
        },
      };
    },
  }),
  codex: Object.freeze({
    userPromptSubmit(options: {
      readonly prompt: string;
      readonly sessionId?: string;
      readonly turnId?: string;
      readonly model?: string;
      readonly cwd?: string;
      readonly permissionMode?: string;
    }): HookTestInvocation {
      return {
        runtime: "codex",
        nativeEvent: "UserPromptSubmit",
        payload: {
          session_id: options.sessionId ?? "fixture-session",
          transcript_path: "/tmp/agent-hook-kit-codex.jsonl",
          cwd: options.cwd ?? "/workspace",
          permission_mode: options.permissionMode ?? "default",
          hook_event_name: "UserPromptSubmit",
          model: options.model ?? "gpt-5.6-codex",
          turn_id: options.turnId ?? "fixture-turn",
          prompt: options.prompt,
        },
      };
    },
    preToolUse: Object.freeze({
      applyPatch(options: {
        readonly patch: string;
        readonly sessionId?: string;
        readonly turnId?: string;
        readonly toolUseId?: string;
        readonly cwd?: string;
      }): Omit<HookInvocation, "nativeEvent"> {
        return {
          runtime: "codex",
          payload: {
            session_id: options.sessionId ?? "fixture-session",
            transcript_path: "/tmp/agent-hook-kit-codex.jsonl",
            cwd: options.cwd ?? "/workspace",
            hook_event_name: "PreToolUse",
            turn_id: options.turnId ?? "fixture-turn",
            tool_name: "apply_patch",
            tool_use_id: options.toolUseId ?? "fixture-tool",
            tool_input: {
              command: options.patch,
            },
          },
        };
      },
    }),
  }),
});
