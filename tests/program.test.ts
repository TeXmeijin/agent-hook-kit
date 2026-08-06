import { describe, expect, it } from "vitest";

import {
  defineDetector,
  defineHookModule,
  defineHooks,
} from "../src/index.js";

describe("Hook Module", () => {
  it("異なるModuleに同じHook IDがある場合は起動前に拒否する", () => {
    const first = defineHookModule({
      detectors: [defineDetector({
        id: "project.duplicate",
        intent: "advise",
        on: "tool.before",
        detect() {
          return undefined;
        },
      })],
    });
    const second = defineHookModule({
      detectors: [defineDetector({
        id: "project.duplicate",
        intent: "enforce",
        on: "tool.after",
        detect() {
          return undefined;
        },
      })],
    });

    expect(() => defineHooks({ modules: [first, second] })).toThrow(
      "Duplicate Hook ID: project.duplicate",
    );
  });
});
