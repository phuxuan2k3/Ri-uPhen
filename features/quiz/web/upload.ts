import { compress } from "../../../core/web/photo.ts";
import { request } from "../../../core/web/request.ts";
import { LIMITS } from "../shared.ts";

export const uploadPhoto = async (file: Blob, side: number) =>
  (await request<{ id: string }>("POST", "/images", { data: await compress(file, side, LIMITS.imageBytes) })).id;
