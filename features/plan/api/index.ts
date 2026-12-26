import type { ApiFeature } from "../../../core/api.ts";
import { planPage } from "./page.ts";
import { cleanup, routes } from "./routes.ts";

export const plan: ApiFeature = { routes, pages: { "/plan/": planPage }, cleanup };
