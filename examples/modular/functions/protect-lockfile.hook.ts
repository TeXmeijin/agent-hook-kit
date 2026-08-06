import {
  defineDetector,
  defineHookModule,
  deny,
} from "agent-hook-kit";

const protectLockfile = defineDetector({
  id: "example.protect-lockfile",
  intent: "enforce",
  on: "tool.before",

  detect({ event }) {
    if (event.data.tool.kind !== "file.mutation") return;
    const lockfile = event.data.tool.changes.find(
      ({ path }) => path === "package-lock.json",
    );
    return lockfile === undefined
      ? undefined
      : deny("Use the project's package manager to update the lockfile.");
  },
});

export default defineHookModule({ detectors: [protectLockfile] });
