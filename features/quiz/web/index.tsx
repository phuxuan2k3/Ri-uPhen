import type { WebFeature } from "../../../core/web/feature.ts";
import { Crab } from "../../../core/web/icons.tsx";
import { BellButton } from "./BellButton.tsx";
import { Editor } from "./Editor.tsx";
import { Manage } from "./Manage.tsx";
import { Notifications } from "./Notifications.tsx";
import { Play } from "./Play.tsx";
import { RieuPhen } from "./RieuPhen.tsx";
import { countNews, useInbox, watchInbox } from "./inbox.ts";

export const quiz: WebFeature = {
  name: "RiêuPhen",
  tagline: "Đố bạn bè, coi ai tối cổ",
  Icon: Crab,
  path: "/rieuphen",
  routes: [
    ["/rieuphen", () => <RieuPhen />],
    ["/create", () => <Editor />],
    ["/q/:id", ({ id }) => <Play key={id} id={id!} />],
    ["/manage/:id", ({ id }) => <Manage key={id} id={id!} />],
    ["/notifications", () => <Notifications />],
  ],
  useBadge: () => countNews(useInbox()),
  Toolbar: BellButton,
  start: watchInbox,
};
