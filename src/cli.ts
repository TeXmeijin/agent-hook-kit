#!/usr/bin/env node

import { appendFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import {
  evaluateHook,
  type HookDiagnostic,
} from "./kernel.js";
import type { Runtime } from "./model.js";
import type { HookProgram } from "./program.js";
import {
  discoverHookTestDirectory,
  getHookTestDefinition,
  loadHookTests,
} from "./testkit/index.js";

interface RunOptions {
  readonly runtime: Runtime;
  readonly configPath: string;
  readonly errorLogPath?: string;
}

async function main(args: readonly string[]): Promise<void> {
  if (args[0] === "test") {
    await runTests(args);
    return;
  }

  const options = parseRunOptions(args);
  const program = await loadProgram(options.configPath);
  const payload = JSON.parse(await readStdin()) as unknown;
  const nativeEvent = readNativeEvent(payload);
  const evaluation = await evaluateHook(program, {
    runtime: options.runtime,
    nativeEvent,
    payload,
  });

  if (
    options.errorLogPath !== undefined
    && evaluation.diagnostics !== undefined
  ) {
    await appendDiagnostics(options.errorLogPath, evaluation.diagnostics);
  }

  process.stdout.write(evaluation.rendered.stdout);
  process.stderr.write(evaluation.rendered.stderr);
  process.exitCode = evaluation.rendered.exitCode;
}

async function runTests(args: readonly string[]): Promise<void> {
  const configuredTestDirectory = readOptionalOption(args, "--tests");
  const testDirectory = configuredTestDirectory === undefined
    ? await discoverHookTestDirectory()
    : resolve(configuredTestDirectory);
  const tests = await loadHookTests(testDirectory);
  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    const definition = getHookTestDefinition(test);
    try {
      await definition.run();
      passed += 1;
      process.stdout.write(`PASS ${definition.name}\n`);
    } catch (error) {
      failed += 1;
      process.stderr.write(
        `FAIL ${definition.name}: ${getErrorMessage(error)}\n`,
      );
    }
  }

  process.stdout.write(`${passed} passed, ${failed} failed\n`);
  process.exitCode = failed === 0 ? 0 : 1;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return typeof error;
}

function readNativeEvent(
  payload: unknown,
): "PreToolUse" | "PostToolUse" | "UserPromptSubmit" | "SessionStart" | "Stop" | "WorktreeCreate" | "WorktreeRemove" {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new TypeError("Hook payload must be an object");
  }

  const nativeEvent = (payload as Record<string, unknown>).hook_event_name;
  if (
    nativeEvent !== "PreToolUse"
    && nativeEvent !== "PostToolUse"
    && nativeEvent !== "UserPromptSubmit"
    && nativeEvent !== "SessionStart"
    && nativeEvent !== "Stop"
    && nativeEvent !== "WorktreeCreate"
    && nativeEvent !== "WorktreeRemove"
  ) {
    throw new TypeError("Unsupported hook_event_name");
  }

  return nativeEvent;
}

function parseRunOptions(args: readonly string[]): RunOptions {
  if (args[0] !== "run") {
    throw new TypeError("Expected command: run");
  }

  const runtime = readOption(args, "--runtime");
  const configPath = readOption(args, "--config");
  const errorLogPath = readOptionalOption(args, "--error-log");

  if (runtime !== "claude" && runtime !== "codex") {
    throw new TypeError("--runtime must be claude or codex");
  }

  return {
    runtime,
    configPath: resolve(configPath),
    ...(errorLogPath === undefined
      ? {}
      : { errorLogPath: resolve(errorLogPath) }),
  };
}

function readOption(args: readonly string[], name: string): string {
  const index = args.indexOf(name);
  const value = index < 0 ? undefined : args[index + 1];

  if (value === undefined || value.startsWith("--")) {
    throw new TypeError(`${name} requires a value`);
  }

  return value;
}

function readOptionalOption(
  args: readonly string[],
  name: string,
): string | undefined {
  const index = args.indexOf(name);
  if (index < 0) return undefined;

  const value = args[index + 1];
  if (value === undefined || value.startsWith("--")) {
    throw new TypeError(`${name} requires a value`);
  }

  return value;
}

async function appendDiagnostics(
  errorLogPath: string,
  diagnostics: readonly HookDiagnostic[],
): Promise<void> {
  const timestamp = new Date().toISOString();
  await appendLogEntries(errorLogPath, diagnostics.map((diagnostic) => ({
    timestamp,
    ...diagnostic,
  })));
}

async function appendLogEntries(
  errorLogPath: string,
  entries: readonly unknown[],
): Promise<void> {
  await mkdir(dirname(errorLogPath), { recursive: true });
  const lines = entries.map((entry) => JSON.stringify(entry)).join("\n");
  await appendFile(errorLogPath, `${lines}\n`, "utf8");
}

async function loadProgram(configPath: string): Promise<HookProgram> {
  const module = await import(pathToFileURL(configPath).href) as {
    readonly default?: unknown;
  };

  if (typeof module.default !== "object" || module.default === null) {
    throw new TypeError("Hook config must default-export defineHooks(...)");
  }

  return module.default as HookProgram;
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];

  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks).toString("utf8");
}

const args = process.argv.slice(2);

main(args).catch(async (error: unknown) => {
  const errorType = error instanceof Error && error.name.length > 0
    ? error.name
    : "UnknownError";
  const errorLogPath = readErrorLogPathForFailure(args);

  if (errorLogPath !== undefined) {
    try {
      await appendLogEntries(errorLogPath, [{
        timestamp: new Date().toISOString(),
        kind: "cli-error",
        ...(readRuntimeForFailure(args) === undefined
          ? {}
          : { runtime: readRuntimeForFailure(args) }),
        errorType,
      }]);
    } catch {
      // The original CLI error remains the primary failure.
    }
  }

  process.stderr.write(`Agent Hook Kit failed: ${errorType}\n`);
  process.exitCode = 1;
});

function readErrorLogPathForFailure(
  args: readonly string[],
): string | undefined {
  try {
    const value = readOptionalOption(args, "--error-log");
    return value === undefined ? undefined : resolve(value);
  } catch {
    return undefined;
  }
}

function readRuntimeForFailure(args: readonly string[]): Runtime | undefined {
  try {
    const runtime = readOption(args, "--runtime");
    return runtime === "claude" || runtime === "codex"
      ? runtime
      : undefined;
  } catch {
    return undefined;
  }
}
