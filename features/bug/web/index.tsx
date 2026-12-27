import type { WebFeature } from "../../../core/web/feature.ts";
import { addPushTargets } from "../../../core/web/push.ts";
import { insight } from "../insight.ts";
import { PROGRESS } from "../shared.ts";
import { Headset } from "./Headset.tsx";
import { progress } from "./inbox.ts";
import { Mine } from "./Mine.tsx";
import { myReports } from "./store.ts";

export const bug: WebFeature = {
  name: "Báo lỗi",
  tagline: "Xem yêu cầu đã gửi",
  Icon: () => <Headset className="size-full text-white" />,
  path: "/bug",
  hidden: true, // vào bằng nút tai nghe trên thanh công cụ, không nằm trong lưới app
  insight,
  routes: [["/bug", () => <Mine />]],
  useBadge: progress.useNews,
  useNotices: () => progress.useNotices((t) => ({ track: "bug-tin", href: "/bug", text: `Yêu cầu "${t.note.slice(0, 60)}": ${(PROGRESS[t.status] ?? PROGRESS.moi!).label.toLowerCase()}` })),
  footer: "Yêu cầu tự xóa sau 30 ngày.",
  start() {
    addPushTargets(() => myReports().map((id) => ({ path: `/bug/reports/${id}/push`, token: "" })));
    progress.watch();
  },
};
