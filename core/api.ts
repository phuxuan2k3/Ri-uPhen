import type { Context, Hono } from "hono";
import type { Insight } from "./insight.ts";

// Đồ dùng chung cho API của mọi app.

export type App = { Bindings: Env };

/** Phần máy chủ của một app. Khai trong worker/features.ts. */
export interface ApiFeature {
  /** Tên app trong số liệu vận hành. Thiếu thì lấy đoạn đầu của đường dẫn API. */
  name?: string;
  /** Các đường dẫn sau /api. */
  routes: Hono<App>;
  /** Đường dẫn nhận dữ liệu lớn hơn 64 KB: { "/api/images": số byte }. */
  bodyLimits?: Record<string, number>;
  /** Các đường dẫn tự giới hạn tốc độ, không tính vào WRITE_LIMIT chung. */
  ownLimit?: string[];
  /** Cùng bản khai với WebFeature.insight. Máy chủ chỉ nhận mã có trong đó. */
  insight?: Insight;
  /** Trang cần thẻ xem trước riêng: { "/q/": hàm trả trang }. */
  pages?: Record<string, (request: Request, env: Env) => Promise<Response>>;
  /** Chạy mỗi giờ để dọn dữ liệu cũ. */
  cleanup?: (env: Env) => Promise<void>;
}

export const DAY = 86_400_000;
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"; // 32 ký tự, bỏ các ký tự dễ nhầm

export function randomId(length: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(length)), (b) => ALPHABET[b % 32]).join("");
}

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function body(c: Context<App>): Promise<Record<string, unknown>> {
  const data: unknown = await c.req.json().catch(() => null);
  return data && typeof data === "object" ? (data as Record<string, unknown>) : {};
}
