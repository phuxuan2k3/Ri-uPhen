import type { ApiFeature } from "../../../core/api.ts";
import { insight } from "../insight.ts";
import { cleanup, routes } from "./routes.ts";

export const dm: ApiFeature = { name: "dm", routes, insight, cleanup };
