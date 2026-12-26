import type { WebFeature } from "../../../core/web/feature.ts";
import { Group } from "./Group.tsx";
import { Coin } from "./Icon.tsx";
import { Start } from "./Start.tsx";

export const split: WebFeature = {
  name: "Chia tiền",
  tagline: "Ăn chung thì vui, chia tiền có cua lo",
  Icon: Coin,
  path: "/split",
  routes: [
    ["/split", () => <Start />],
    ["/split/:id", ({ id }) => <Group key={id} id={id!} />],
  ],
  footer: "Nhóm tự xóa sau 30 ngày không ai mở.",
};
