import type { ApiFeature } from "../../../core/api.ts";
import { insight } from "../insight.ts";
import { planPage } from "./page.ts";
import { cleanup, routes } from "./routes.ts";

export const plan: ApiFeature = { routes, insight, pages: { "/plan/": planPage }, cleanup };
