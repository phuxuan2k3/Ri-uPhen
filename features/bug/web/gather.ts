import { trail } from "../../../core/web/track.ts";
import { deviceOf, LIMITS, placeOf, type Detail } from "../shared.ts";

/** Gom thông tin để dựng lại lỗi. Chỉ có mã và loại máy, không có nội dung. */
export function gather(): Detail {
  const root = document.documentElement;
  return {
    ...trail(LIMITS.steps),
    version: String(import.meta.env.VITE_VERSION),
    device: deviceOf(navigator.userAgent),
    place: placeOf(navigator.userAgent),
    size: `${innerWidth}x${innerHeight}`,
    theme: root.dataset.theme === "noel" ? "noel" : "thuong",
  };
}
