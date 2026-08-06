import type {
  ContextProvider,
  ContextProviderDefinition,
  Detector,
  DetectorDefinition,
  DetectorIntent,
  HookEventKind,
} from "./model.js";

const programDefinition = Symbol("agent-hook-kit.program-definition");
const hookModuleDefinition = Symbol("agent-hook-kit.hook-module-definition");

export interface HookProgram {
  readonly [programDefinition]: HookProgramDefinition;
}

interface HookProgramDefinition {
  readonly detectors: readonly Detector[];
  readonly contextProviders: readonly ContextProvider[];
}

export interface HookModule {
  readonly [hookModuleDefinition]: HookModuleDefinition;
}

interface HookModuleDefinition {
  readonly detectors: readonly Detector[];
  readonly contextProviders: readonly ContextProvider[];
}

export function defineDetector<
  const K extends HookEventKind,
  const I extends DetectorIntent,
>(definition: DetectorDefinition<K, I>): Detector<K, I> {
  return Object.freeze({ ...definition });
}

export function defineContextProvider<
  const K extends HookEventKind,
>(definition: ContextProviderDefinition<K>): ContextProvider<K> {
  return Object.freeze({ ...definition });
}

export function defineHookModule(options: {
  readonly detectors?: readonly Detector[];
  readonly contextProviders?: readonly ContextProvider[];
}): HookModule {
  return Object.freeze({
    [hookModuleDefinition]: Object.freeze({
      detectors: Object.freeze([...(options.detectors ?? [])]),
      contextProviders: Object.freeze([...(options.contextProviders ?? [])]),
    }),
  });
}

export function defineHooks(options: {
  readonly detectors?: readonly Detector[];
  readonly contextProviders?: readonly ContextProvider[];
  readonly modules?: readonly HookModule[];
}): HookProgram {
  const modules = options.modules ?? [];
  const detectors = [
    ...(options.detectors ?? []),
    ...modules.flatMap(
      (hookModule) => getHookModuleDefinition(hookModule).detectors,
    ),
  ];
  const contextProviders = [
    ...(options.contextProviders ?? []),
    ...modules.flatMap(
      (hookModule) => getHookModuleDefinition(hookModule).contextProviders,
    ),
  ];

  assertUniqueHookIds([...detectors, ...contextProviders]);

  return Object.freeze({
    [programDefinition]: Object.freeze({
      detectors: Object.freeze(detectors),
      contextProviders: Object.freeze(contextProviders),
    }),
  });
}

function assertUniqueHookIds(
  hooks: readonly { readonly id: string }[],
): void {
  const ids = new Set<string>();
  for (const hook of hooks) {
    if (ids.has(hook.id)) {
      throw new TypeError(`Duplicate Hook ID: ${hook.id}`);
    }
    ids.add(hook.id);
  }
}

export function getProgramDefinition(
  program: HookProgram,
): HookProgramDefinition {
  return program[programDefinition];
}

export function getHookModuleDefinition(
  hookModule: HookModule,
): HookModuleDefinition {
  const definition = hookModule[hookModuleDefinition];
  if (definition === undefined) {
    throw new TypeError("Hook Module must be created with defineHookModule");
  }

  return definition;
}
