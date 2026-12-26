import type { WebFeature } from "../../../core/web/feature.ts";
import { insight } from "../insight.ts";
import { Group } from "./Group.tsx";
import { Coin } from "./Icon.tsx";
import { Start } from "./Start.tsx";

export const split: WebFeature = {
  name: "Chia tiền",
  tagline: "Ăn chung thì vui, chia tiền có cua lo",
  Icon: Coin,
  path: "/split",
  insight,
  routes: [
    ["/split", () => <Start />],
    ["/split/:id", ({ id }) => <Group key={id} id={id!} />],
  ],
  footer: "Nhóm tự xóa sau 30 ngày không ai mở.",
};
