import type { Problem } from "../text.ts";
import { trackApi } from "./track.ts";

export class ApiError extends Error {
  constructor(readonly problem: Problem, readonly status: number) {
    super(problem.message);
  }
}

export async function request<T>(method: string, path: string, options: { data?: unknown; token?: string; timeout?: number } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(options.data !== undefined && { "Content-Type": options.data instanceof Blob ? options.data.type : "application/json" }),
        ...(options.token && { "X-Owner-Token": options.token }),
      },
      body: options.data === undefined ? undefined : options.data instanceof Blob ? options.data : JSON.stringify(options.data),
      signal: AbortSignal.timeout?.(options.timeout ?? 20_000), // mạng yếu thì báo lỗi thay vì chờ mãi
    });
  } catch {
    trackApi(method, path, 0);
    throw new ApiError({ message: "Không kết nối được. Kiểm tra mạng rồi thử lại nhé." }, 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) trackApi(method, path, res.status);
  if (!res.ok) throw new ApiError(body?.message ? body : { message: "Có lỗi xảy ra, thử lại sau nhé" }, res.status);
  return body as T;
}

export const messageOf = (err: unknown) => (err instanceof ApiError ? err.message : "Có lỗi xảy ra, thử lại sau nhé");
