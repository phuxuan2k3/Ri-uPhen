import type { ApiFeature } from "../../../core/api.ts";
import { recordQuota } from "../../../core/metrics.ts";
import { aiRoutes, sweepAiUses } from "./ai.ts";
import { quizPage } from "./page.ts";
import { expiry, routes, sweepImages } from "./routes.ts";
import { LIMITS } from "../shared.ts";
import { insight } from "../insight.ts";

export const quiz: ApiFeature = {
  name: "quiz",
  routes: routes.route("/", aiRoutes),
  insight,
  bodyLimits: { "/api/images": LIMITS.imageBytes },
  pages: { "/q/": quizPage },
  async cleanup(env) {
    await env.DB.prepare("DELETE FROM quizzes WHERE created_at < ? OR last_active < ?").bind(...expiry()).run();
    await sweepImages(env.DB);
    await sweepAiUses(env.DB);
    const kept = await env.DB.prepare("SELECT COUNT(*) AS n FROM images").first<{ n: number }>();
    recordQuota(env, "images", kept?.n ?? 0, LIMITS.images);
  },
};
