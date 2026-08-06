import {
  defineHooks,
  loadHookModules,
} from "agent-hook-kit";

const modules = await loadHookModules(
  new URL("./functions/", import.meta.url),
);

export default defineHooks({ modules });
