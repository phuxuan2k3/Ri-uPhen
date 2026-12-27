import type { WebFeature } from "../../../core/web/feature.ts";
import { addPushTargets } from "../../../core/web/push.ts";
import { insight } from "../insight.ts";
import { Group } from "./Group.tsx";
import { Coin } from "./Icon.tsx";
import { inbox } from "./inbox.ts";
import { useNotices } from "./Notices.tsx";
import { Start } from "./Start.tsx";
import { knownGroups } from "./store.ts";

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
  useBadge: inbox.useNews,
  useNotices,
  footer: "Nhóm tự xóa sau 30 ngày không ai mở.",
  start() {
    addPushTargets(() => knownGroups().filter((g) => g.token).slice(0, 20).map((g) => ({ path: `/split/groups/${g.id}/push`, token: g.token! })));
    inbox.watch();
  },
};
