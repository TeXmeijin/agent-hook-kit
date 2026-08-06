import { getRuntimeAdapter } from "./adapters/index.js";
import { claimContextDelivery } from "./context-delivery.js";
import type {
  HookEvent,
  HookEffect,
  NativeHookEvent,
  NativeResponse,
  Runtime,
} from "./model.js";
import {
  getProgramDefinition,
  type HookProgram,
} from "./program.js";

export interface HookInvocation {
  readonly runtime: Runtime;
  readonly nativeEvent: NativeHookEvent;
  readonly payload: unknown;
}

export interface HookEvaluation {
  readonly event: HookEvent | null;
  readonly effects: readonly HookEffect[];
  readonly diagnostics?: readonly HookDiagnostic[];
  readonly rendered: NativeResponse;
}

export type HookDiagnostic =
  | {
      readonly kind: "detector-error";
      readonly detectorId: string;
      readonly errorType: string;
      readonly failure: "open" | "closed";
    }
  | {
      readonly kind: "adapter-error";
      readonly runtime: Runtime;
      readonly nativeEvent: NativeHookEvent;
      readonly errorType: string;
      readonly failure: "open" | "closed";
    }
  | {
      readonly kind: "context-provider-error";
      readonly contextProviderId: string;
      readonly errorType: string;
      readonly failure: "open";
    };

export async function evaluateHook(
  program: HookProgram,
  invocation: HookInvocation,
): Promise<HookEvaluation> {
  const adapter = getRuntimeAdapter(
    invocation.runtime,
    invocation.nativeEvent,
  );
  let event: HookEvent;

  try {
    event = adapter.decode(invocation.payload);
  } catch (error) {
    const failure = getAdapterFailure(program, adapter.eventKind);
    const effects: HookEffect[] = failure === "closed"
      ? [{
          kind: "deny-tool",
          reason: "Hook input validation failed closed",
        }]
      : [];

    return {
      event: null,
      effects,
      diagnostics: [{
        kind: "adapter-error",
        runtime: invocation.runtime,
        nativeEvent: invocation.nativeEvent,
        errorType: getErrorType(error),
        failure,
      }],
      rendered: adapter.encode(effects),
    };
  }
  const controller = new AbortController();
  const effects: HookEffect[] = [];
  const diagnostics: HookDiagnostic[] = [];

  for (const detector of getProgramDefinition(program).detectors) {
    if (detector.on !== event.kind) {
      continue;
    }

    const failure = detector.failure
      ?? (detector.intent === "enforce" ? "closed" : "open");

    try {
      const detection = await detector.detect({
        event,
        signal: controller.signal,
      });

      if (detection !== undefined) {
        effects.push(detection);
      }
    } catch (error) {
      diagnostics.push({
        kind: "detector-error",
        detectorId: detector.id,
        errorType: getErrorType(error),
        failure,
      });

      if (failure === "closed") {
        effects.push({
          kind: "deny-tool",
          reason: `Detector ${detector.id} failed closed`,
        });
      }
    }
  }

  for (const contextProvider of getProgramDefinition(program).contextProviders) {
    if (contextProvider.on !== event.kind) {
      continue;
    }

    try {
      const context = await contextProvider.provide({
        event,
        signal: controller.signal,
      });

      if (
        context !== undefined
        && claimContextDelivery(contextProvider, event)
      ) {
        effects.push(context);
      }
    } catch (error) {
      diagnostics.push({
        kind: "context-provider-error",
        contextProviderId: contextProvider.id,
        errorType: getErrorType(error),
        failure: "open",
      });
    }
  }

  return {
    event,
    effects,
    ...(diagnostics.length === 0 ? {} : { diagnostics }),
    rendered: adapter.encode(effects),
  };
}

function getAdapterFailure(
  program: HookProgram,
  eventKind: HookEvent["kind"],
): "open" | "closed" {
  const hasFailClosedDetector = getProgramDefinition(program).detectors.some(
    (detector) => {
      if (detector.on !== eventKind) return false;
      if (detector.failure === "closed") return true;
      if (detector.failure === "open") return false;

      return detector.intent === "enforce";
    },
  );

  return hasFailClosedDetector ? "closed" : "open";
}

function getErrorType(error: unknown): string {
  if (error instanceof Error && error.name.length > 0) {
    return error.name;
  }

  return typeof error;
}
