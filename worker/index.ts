import { api } from "./api.ts";
import { FEATURES } from "./features.ts";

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
  fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) return api.fetch(request, env, ctx);
    for (const { pages = {} } of FEATURES) for (const [prefix, page] of Object.entries(pages)) if (pathname.startsWith(prefix)) return page(request, env);
    return homePage(request, env);
  },
  async scheduled(_event, env) {
    const done = await Promise.allSettled(FEATURES.map((f) => f.cleanup?.(env))); // app này lỗi thì app khác vẫn dọn
    for (const r of done) if (r.status === "rejected") console.error(r.reason);
  },
} satisfies ExportedHandler<Env>;
