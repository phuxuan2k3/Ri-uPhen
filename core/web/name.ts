import { drawName } from "../names.ts";
import { load, save } from "./storage.ts";

/** Tên đang dùng, chọn ở màn hình chính. */
export const loadName = () => load<string>("name", "");
export const saveName = (name: string) => save("name", name);

let deck: { left: string[]; last: string } | null = null;
/** Tên gợi ý kế tiếp. Nhớ trên máy nên tải lại trang vẫn đi tiếp, không lặp sớm. */
export function nextName(): string {
  deck ??= load("names", { left: [], last: "" });
  const { name, left } = drawName(deck.left, deck.last);
  save("names", (deck = { left, last: name }));
  return name;
}
