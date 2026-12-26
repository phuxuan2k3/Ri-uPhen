import type { ApiFeature } from "../../../core/api.ts";
import { insight } from "../insight.ts";
import { splitPage } from "./page.ts";
import { expiry, routes } from "./routes.ts";

export const split: ApiFeature = {
  name: "split",
  routes,
  insight,
  pages: { "/split/": splitPage },
  async cleanup(env) {
    await env.DB.prepare("DELETE FROM split_groups WHERE last_active < ?").bind(expiry()).run();
  },
};
