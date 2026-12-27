import { DAY, type ApiFeature } from "../../../core/api.ts";
import { insight } from "../insight.ts";
import { chatPage } from "./page.ts";
import { routes } from "./routes.ts";

export const chat: ApiFeature = {
  name: "chat",
  routes,
  insight,
  pages: { "/chat": chatPage },
  async cleanup(env) { // tin nhắn và phòng tự dọn trong Durable Object
    await env.DB.prepare("DELETE FROM chat_reports WHERE reported_at < ?").bind(Date.now() - 7 * DAY).run();
    await env.DB.prepare("DELETE FROM chat_mentions WHERE at < ?").bind(Date.now() - DAY).run();
  },
};
