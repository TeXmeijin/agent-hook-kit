import {
  addContext,
  defineContextProvider,
  defineHooks,
} from "agent-hook-kit";

const sessionGuidance = defineContextProvider({
  id: "project.session-guidance",
  on: "user.prompt.submit",
  delivery: "once-per-session",

  provide() {
    return addContext(
      "For long responses with multiple topics, use descriptive section headings.",
    );
  },
});

export default defineHooks({
  contextProviders: [sessionGuidance],
});
