import type { WebFeature } from "../../../core/web/feature.ts";
import { insight } from "../insight.ts";
import { addPushTargets } from "../../../core/web/push.ts";
import { Create } from "./Create.tsx";
import { countNews, useInbox, watchInbox } from "./inbox.ts";
import { useNotices } from "./Notices.tsx";
import { Plan } from "./Plan.tsx";
import { joinedPlans, ownedPlans } from "./store.ts";

const Icon = () => (
  <svg viewBox="0 0 48 48" aria-hidden className="size-full" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="11" y="13" width="26" height="24" rx="3" /><path d="M11 20h26M18 9v7M30 9v7M18.5 28.5l4 4 7-8" />
  </svg>
);

export const plan: WebFeature = {
  name: "Chốt kèo",
  tagline: "Hết để coi, hết sao cũng được",
  Icon,
  path: "/plan",
  insight,
  routes: [
    ["/plan", () => <Create />],
    ["/plan/:id", ({ id }) => <Plan key={id} id={id!} />],
  ],
  useBadge: () => countNews(useInbox()),
  useNotices,
  footer: "Kèo tự xóa 3 ngày sau giờ hẹn.",
  start() {
    addPushTargets(() => [...ownedPlans().slice(0, 20), ...joinedPlans()].map(({ id, token }) => ({ path: `/plans/${id}/push`, token })));
    watchInbox();
  },
};
