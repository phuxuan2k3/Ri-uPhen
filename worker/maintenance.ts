import { Hono, type MiddlewareHandler } from "hono";
import { body, type ApiFeature, type App } from "../core/api.ts";
import { MAINTENANCE_MESSAGE, offApps, setOff } from "../core/maintenance.ts";
import { checkKey } from "../features/insight/api/guard.ts"; // chung khóa với trang /admin

/** Chặn mọi API của app đang tắt. App nào giữ đường dẫn nào thì đọc từ chính bản khai route của nó. */
export function maintenanceGate(apps: ApiFeature[]): MiddlewareHandler<App> {
  const owner = new Map(apps.flatMap((f) => f.routes.routes.map((r) => [r.path.split("/")[1]!, f.name!] as const)));
  return async (c, next) => {
    const app = owner.get(c.req.path.split("/")[2] ?? ""); // /api/<đoạn đầu>/...
    if (app && (await offApps(c.env.DB)).includes(app)) return c.json({ message: MAINTENANCE_MESSAGE }, 503);
    await next();
  };
}

export function maintenanceRoutes(apps: ApiFeature[]) {
  const names = apps.map((f) => f.name!);
  const routes = new Hono<App>();
  routes.get("/maintenance", async (c) => c.json({ off: await offApps(c.env.DB) }));
  routes.post("/maintenance", async (c) => {
    const denied = await checkKey(c);
    if (denied) return denied;
    const { app, off } = await body(c);
    if (typeof app !== "string" || !names.includes(app) || typeof off !== "boolean") return c.json({ message: "Không có app này" }, 400);
    return c.json({ off: await setOff(c.env.DB, app, off) });
  });
  return routes;
}
