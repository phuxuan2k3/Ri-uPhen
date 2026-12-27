import { collect, COLLECT_CRON, recordCron } from "../features/monitor/api/collect.ts";
import { offApps } from "../core/maintenance.ts";
import { api } from "./api.ts";
import { FEATURES } from "./features.ts";
import { measurePage } from "./measure.ts";

/** Trang chủ: chỉ đổi URL trong thẻ xem trước thành tuyệt đối, vì Facebook/Zalo không nhận đường dẫn tương đối. */
async function homePage(request: Request, env: Env): Promise<Response> {
  return new HTMLRewriter()
    .on('meta[property="og:url"], meta[property="og:image"]', {
      element: (el) => void el.setAttribute("content", new URL(el.getAttribute("content") ?? "/", request.url).href),
    })
    .transform(await env.ASSETS.fetch(request));
}

export { ChatRoom } from "../features/chat/api/room.ts"; // Durable Object phải được xuất từ đây

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) return api.fetch(request, env, ctx);
    for (const { name, pages = {} } of FEATURES) for (const [prefix, page] of Object.entries(pages)) if (pathname.startsWith(prefix)) {
      // Đang bảo trì thì không dựng thẻ xem trước từ dữ liệu, giao diện tự hiện màn bảo trì
      if (name && (await offApps(env.DB)).includes(name)) break;
      return measurePage(request, env, prefix, () => page(request, env));
    }
    return measurePage(request, env, null, () => homePage(request, env));
  },
  async scheduled(event, env) {
    if (event.cron === COLLECT_CRON) return collect(env, event.scheduledTime);
    const done = await Promise.allSettled(FEATURES.map((f) => f.cleanup?.(env))); // app này lỗi thì app khác vẫn dọn
    for (const r of done) if (r.status === "rejected") console.error(r.reason);
    recordCron(env, "cleanup", done.filter((r) => r.status === "rejected").length);
  },
} satisfies ExportedHandler<Env>;
