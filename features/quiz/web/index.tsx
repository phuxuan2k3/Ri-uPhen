import type { WebFeature } from "../../../core/web/feature.ts";
import { addPushTargets } from "../../../core/web/push.ts";
import { ownedQuizzes } from "./store.ts";
import { Crab } from "../../../core/web/icons.tsx";
import { Editor } from "./Editor.tsx";
import { Manage } from "./Manage.tsx";
import { useNotices } from "./Notices.tsx";
import { Play } from "./Play.tsx";
import { RieuPhen } from "./RieuPhen.tsx";
import { insight } from "../insight.ts";
import { countNews, useInbox, watchInbox } from "./inbox.ts";

export const quiz: WebFeature = {
  name: "RiêuPhen",
  tagline: "Đố bạn bè, coi ai tối cổ",
  Icon: Crab,
  path: "/rieuphen",
  insight,
  routes: [
    ["/rieuphen", () => <RieuPhen />],
    ["/create", () => <Editor />],
    ["/q/:id", ({ id }) => <Play key={id} id={id!} />],
    ["/manage/:id", ({ id }) => <Manage key={id} id={id!} />],
  ],
  useBadge: () => countNews(useInbox()),
  useNotices,
  footer: "Quiz tự xóa sau 1 ngày không ai làm.",
  start() {
    addPushTargets(() => ownedQuizzes().slice(0, 20).map(({ id, token }) => ({ path: `/quizzes/${id}/push`, token })));
    watchInbox();
  },
};
