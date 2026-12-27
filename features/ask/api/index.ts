import type { ApiFeature } from "../../../core/api.ts";
import { LIMITS } from "../shared.ts";
import { insight } from "../insight.ts";
import { askPage } from "./page.ts";
import { cleanup, routes } from "./routes.ts";

export const ask: ApiFeature = {
  name: "ask", routes, insight, cleanup,
  pages: { "/ask/": askPage },
  bodyLimits: { "/api/ask/questions": Math.ceil((LIMITS.photoBytes + LIMITS.audioBytes) * 4 / 3) + 8 * 1024 },
};
