import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { App } from "../core/api.ts";
import { people } from "../core/people.ts";
import { pushKey } from "../core/push.ts";
import { APPS, FEATURES } from "./features.ts";
import { maintenanceGate, maintenanceRoutes } from "./maintenance.ts";
import { measureApi } from "./measure.ts";

// Phần chung của mọi API: giới hạn dung lượng, chống bấm liên tục, báo lỗi. API của từng app nằm trong features/<app>/api.
export const api = new Hono<App>().basePath("/api");

api.use(measureApi); // phải đứng đầu để đo cả lượt bị chặn
api.use(async (c, next) => {
  await next();
  if (c.res.status === 101) return; // WebSocket: không được đụng vào phản hồi
  if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store");
});
const sizeLimit = (maxSize: number) => bodyLimit({ maxSize, onError: (c) => c.json({ message: "Dữ liệu gửi lên quá lớn" }, 413) });
const textLimit = sizeLimit(64 * 1024);
const bigger = new Map(FEATURES.flatMap((f) => Object.entries(f.bodyLimits ?? {})).map(([path, max]) => [path, sizeLimit(max)]));
const ownLimit = new Set(FEATURES.flatMap((f) => f.ownLimit ?? []));
api.use((c, next) => (bigger.get(c.req.path) ?? textLimit)(c, next));
api.use(async (c, next) => {
  if (!ownLimit.has(c.req.path)) {
    const limit = c.req.method === "GET" ? c.env.READ_LIMIT : c.env.WRITE_LIMIT;
    const { success } = await limit.limit({ key: c.req.header("cf-connecting-ip") ?? "local" });
    if (!success) return c.json({ message: "Bạn thao tác nhanh quá, chờ một phút rồi thử lại nhé" }, 429);
  }
  await next();
});
api.use(maintenanceGate(APPS));
api.onError((err, c) => {
  console.error(err);
  return c.json({ message: "Máy chủ đang gặp lỗi, thử lại sau nhé" }, 500);
});

api.get("/push-key", (c) => c.json({ key: pushKey(c.env) }));
api.route("/", people);
api.route("/", maintenanceRoutes(APPS));
for (const feature of FEATURES) api.route("/", feature.routes);
api.all("*", (c) => c.json({ message: "Không có API này" }, 404));
