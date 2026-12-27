import type { WebFeature } from "../../../core/web/feature.ts";
import { addPushTargets } from "../../../core/web/push.ts";
import { insight } from "../insight.ts";
import { answers } from "./answers.ts";
import { Box } from "./Box.tsx";
import { countNews, useInbox, watchInbox } from "./inbox.ts";
import { useNotices } from "./Notices.tsx";
import { Start } from "./Start.tsx";
import { askedBoxes, ownedBox, senderKey } from "./store.ts";

const Icon = () => (
  <svg viewBox="0 0 48 48" aria-hidden className="size-full" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 14a5 5 0 0 1 5-5h20a5 5 0 0 1 5 5v14a5 5 0 0 1-5 5h-9l-9 7v-7h-2a5 5 0 0 1-5-5z" />
    <path d="M19.5 17.5a4.500 4.500 0 1 1 6 4.200c-1.200.500-1.500 1.300-1.500 2.300M24 28.5v.100" />
  </svg>
);

export const ask: WebFeature = {
  name: "Hỏi Lén",
  tagline: "Hỏi gì cũng được, khỏi ký tên",
  Icon,
  path: "/ask",
  insight,
  routes: [
    ["/ask", () => <Start />],
    ["/ask/:id", ({ id }) => <Box key={id} id={id!} />],
  ],
  useBadge: () => countNews(useInbox()) + answers.useNews(),
  useNotices,
  footer: "Câu hỏi tự xóa sau 14 ngày.",
  start() {
    addPushTargets(() => (ownedBox() ? [{ path: `/ask/boxes/${ownedBox()!.id}/push`, token: ownedBox()!.token }] : []));
    addPushTargets(() => askedBoxes().map((id) => ({ path: `/ask/boxes/${id}/push/sender`, token: senderKey() })));
    watchInbox();
    answers.watch();
  },
};
