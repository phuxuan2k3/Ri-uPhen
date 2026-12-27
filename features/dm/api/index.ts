import type { ApiFeature } from "../../../core/api.ts";
import { insight } from "../insight.ts";
import { LIMITS } from "../shared.ts";
import { cleanup, routes } from "./routes.ts";

export const dm: ApiFeature = {
  name: "dm", routes, insight, cleanup,
  bodyLimits: { "/api/dm/media": Math.ceil(LIMITS.audioBytes * 4 / 3) + 8 * 1024 },
};
