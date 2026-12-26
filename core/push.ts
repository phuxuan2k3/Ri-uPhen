// Thông báo đẩy (Web Push). Gửi tín hiệu rỗng, không kèm tên hay điểm, nên không phải mã hóa nội dung
// và máy chủ của Google/Apple/Mozilla không biết nội dung. Câu chữ nằm trong public/sw.js.

import { recordMetric } from "./metrics.ts";

type PushEnv = Env & { VAPID_PRIVATE_KEY?: string }; // khóa riêng dạng JWK; thiếu thì tắt thông báo đẩy

const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;

/** Chỉ nhận địa chỉ của các hãng trình duyệt, để không ai bắt máy chủ gọi tới chỗ lạ. */
export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000 || !URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" && !url.port && HOSTS.test(url.hostname);
}

const base64url = (data: Uint8Array | string) =>
  btoa(typeof data === "string" ? data : String.fromCharCode(...data)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64url = (text: string) => atob(text.replace(/-/g, "+").replace(/_/g, "/"));

function privateKey(env: Env): JsonWebKey | null {
  const raw = (env as PushEnv).VAPID_PRIVATE_KEY;
  return raw ? (JSON.parse(raw) as JsonWebKey) : null;
}

/** Khóa công khai cho trình duyệt đăng ký. */
export function pushKey(env: Env): string | null {
  const jwk = privateKey(env);
  return jwk && base64url(`\x04${fromBase64url(jwk.x!)}${fromBase64url(jwk.y!)}`);
}

/**
 * Báo tới các máy đã đăng ký. Mỗi app tự giữ bảng địa chỉ của mình.
 * topic: nhiều tin cùng topic dồn lại thì máy đang tắt chỉ nhận một. Trả về các địa chỉ đã chết để app xóa.
 */
export async function sendPush(env: Env, endpoints: string[], topic: string, origin: string): Promise<string[]> {
  const jwk = privateKey(env);
  if (!jwk || !endpoints.length) return [];
  const dead: string[] = [];
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);

  const sent = await Promise.allSettled(endpoints.map(async (endpoint) => {
    const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: origin };
    const unsigned = `${base64url('{"typ":"JWT","alg":"ES256"}')}.${base64url(JSON.stringify(claims))}`;
    const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned));
    const res = await fetch(endpoint, {
      method: "POST",
      redirect: "manual",
      headers: {
        Authorization: `vapid t=${unsigned}.${base64url(new Uint8Array(signature))}, k=${pushKey(env)}`,
        TTL: "86400",
        Topic: topic,
      },
    });
    if (res.status === 404 || res.status === 410) // người dùng đã tắt thông báo
      dead.push(endpoint);
    else if (!res.ok) throw new Error(`push ${res.status}`);
  }));
  const failed = sent.filter((r) => r.status === "rejected");
  if (failed.length) {
    console.warn(`push: hỏng ${failed.length}/${endpoints.length}`, String(failed[0]!.reason));
    recordMetric(env, { app: "push", name: "push_failed", value: failed.length });
  }
  return dead;
}
