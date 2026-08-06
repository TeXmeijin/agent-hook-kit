import { createHash } from "node:crypto";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { ContextProvider, HookEvent } from "./model.js";

export function claimContextDelivery(
  contextProvider: ContextProvider,
  event: HookEvent,
): boolean {
  if (contextProvider.delivery !== "once-per-session") return true;

  const key = createHash("sha256")
    .update(`${contextProvider.id}\0${event.runtime}\0${event.sessionId}`)
    .digest("hex");
  const stateDirectory = process.env.AGENT_HOOK_KIT_STATE_DIR
    ?? join(tmpdir(), "agent-hook-kit", "state");

  try {
    mkdirSync(stateDirectory, { recursive: true });
    closeSync(openSync(join(stateDirectory, key), "wx"));
    return true;
  } catch (error) {
    if (
      error instanceof Error
      && "code" in error
      && error.code === "EEXIST"
    ) {
      return false;
    }

    // 状態保存の障害によって文脈そのものを失わない。
    return true;
  }
}
