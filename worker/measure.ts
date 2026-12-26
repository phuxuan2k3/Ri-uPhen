import type { MiddlewareHandler } from "hono";
import { matchedRoutes } from "hono/route";
import type { App } from "../core/api.ts";
import { recordCall } from "../core/metrics.ts";
import { FEATURES } from "./features.ts";

// Đếm và đo mỗi lượt API, mỗi lượt mở trang. Một yêu cầu ghi nhiều nhất một điểm.
// Trong Worker, đồng hồ chỉ chạy khi chờ I/O, nên con số là thời gian chờ (D1, AI), không gồm CPU.

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
const methodOf = (method: string) => (METHODS.includes(method) ? method : "OTHER");
const appOf = new Map(FEATURES.flatMap((f) => f.routes.routes.map(({ path }) => [path, f.name ?? path.split("/")[1]!] as const)));

export const measureApi: MiddlewareHandler<App> = async (c, next) => {
  const start = Date.now();
  await next();
  // Mẫu khai trong code, ví dụ /quizzes/:id. Đường dẫn lạ gộp vào "other", không bao giờ ghi đường dẫn thật
  const name = matchedRoutes(c).find((r) => !r.path.includes("*"))?.path.slice("/api".length) ?? "other";
  recordCall(c.env, { kind: "api", name, method: methodOf(c.req.method), app: appOf.get(name) ?? "core", status: c.res.status, ms: Date.now() - start });
};

/** prefix: "/q/" thành "/q/*". Trang không có phần riêng thì chỉ nhận trang chủ, còn lại là "other". */
export async function measurePage(request: Request, env: Env, prefix: string | null, page: () => Promise<Response>): Promise<Response> {
  const { pathname } = new URL(request.url);
  const name = prefix ? `${prefix}*` : ["/", "/rieuphen"].includes(pathname) ? pathname : "other";
  const start = Date.now();
  let status = 500;
  try {
    const res = await page();
    status = res.status;
    return res;
  } finally {
    recordCall(env, { kind: "page", name, method: methodOf(request.method), app: prefix?.split("/")[1] ?? "home", status, ms: Date.now() - start });
  }
}
