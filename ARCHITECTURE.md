# Architecture

[English](./ARCHITECTURE.md) | [日本語](./ARCHITECTURE.ja.md)

Agent Hook Kit separates runtime-specific input and output from reusable Hook
logic. Each project owns its Hook definitions, while the package validates
payloads, provides shared types, evaluates Hooks, and converts effects into
runtime-specific responses.

## Hook execution path

```mermaid
flowchart TB
    A[Claude Code configuration] --> C[Agent Hook Kit CLI]
    B[Codex Hook configuration] --> C
    C --> D[Decode with Runtime Adapter]
    D --> E[Typed shared event]
    E --> F[Hook Kernel]
    F --> M[Hook Module]
    M --> G[Detector]
    M --> H[ContextProvider]
    G --> I[Hook Effect]
    H --> I
    I --> J[Encode with Runtime Adapter]
    J --> K[Standard output and exit code]
```

## One Hook invocation

```mermaid
sequenceDiagram
    participant R as Coding Agent Runtime
    participant C as CLI
    participant A as Runtime Adapter
    participant K as Hook Kernel
    participant P as Project Hook Program

    R->>C: Runtime-specific JSON through standard input
    C->>A: Decode for the selected runtime and event
    alt Payload matches a known contract
        A-->>K: Typed shared event
        K->>P: Run matching providers and detectors
        P-->>K: Hook Effect
        K->>A: Pass the effect
        A-->>C: Runtime-specific response
        C-->>R: JSON or empty standard output
    else Required field is missing or has the wrong type
        A-->>K: Adapter Error
        K-->>C: Payload-free diagnostic and failure policy
        C-->>R: Runtime-specific allow or deny response
    end
```

## Types and adapters

```text
src/model.ts
  Runtime-specific input types
  Shared Hook events
  Runtime-specific source extensions
  Hook Effect

src/adapters/claude.ts
  Runtime validation of Claude Code payloads
  Conversion from Claude Code JSON to shared events
  Conversion from Hook effects to Claude Code responses

src/adapters/codex.ts
  Runtime validation of Codex CLI payloads
  Conversion from Codex JSON to shared events
  Conversion from Hook effects to Codex responses

src/kernel.ts
  Failure policies
  Detector and ContextProvider execution
  In-process diagnostics
```

## Consuming-project layout

Install Agent Hook Kit as a development dependency in each consuming project.
Keep project-specific rules under the shareable
`.claude/hooks/agent-hook-kit/` directory, with the central configuration
separate from individual Hook Modules.

```text
project/
├── .claude/
│   └── hooks/
│       └── agent-hook-kit/
│           ├── agent-hooks.config.ts
│           ├── functions/
│           │   ├── protect-files.hook.ts
│           │   └── review-output.hook.ts
│           └── tests/
│               ├── protect-files.hook.test.ts
│               └── review-output.hook.test.ts
├── package.json
├── lockfile
└── node_modules/
    └── agent-hook-kit/
```

Do not copy the framework itself into a project-specific hidden directory.
Each project selects its package version independently and records it in its
lockfile.

`agent-hooks.config.ts` uses `loadHookModules()` to load
`functions/*.hook.ts` in filename order. Each Module default-exports the value
returned by `defineHookModule()`. Adding a Hook does not require changing a
central registration array, reducing conflicts when several contributors add
different Hooks. Duplicate IDs fail during configuration loading to prevent
accidental double execution. Use `.mts` and `.hook.mts` in projects that are
not configured as ES modules.

Define Hook tests with `defineHookTest()` and place them under
`.claude/hooks/*/tests/*.hook.test.ts`. `agent-hook-kit test` discovers the
project's single test directory and runs each test in filename order. The
consuming project does not need individual package scripts or a central test
list. Only non-standard layouts with multiple test directories need an
explicit `--tests` argument.

## Current observability scope

The Kernel produces payload-free diagnostics containing an error category,
runtime, event, and failure policy. Diagnostics do not include raw prompts,
commands, paths, patches, or file contents.

Only when `--error-log <path>` is specified does the CLI record Adapter
contract mismatches and startup failures in JSON Lines format. Recording the
log location in the runtime Hook configuration lets an unfamiliar agent find
it from the configuration. Agent Hook Kit does not collect Hook invocation
counts or send telemetry externally.
