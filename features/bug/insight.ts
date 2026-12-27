import type { Insight } from "../../core/insight.ts";

export const insight: Insight = {
  id: "bug",
  name: "Báo lỗi",
  screens: { "/bug": "Yêu cầu đã gửi" },
  ends: ["/bug"],
  events: { "bug-tao": "Gửi yêu cầu mới", "bug-tin": "Mở tin tiến độ" },
  api: ["/bug/reports", "/bug/mine", "/bug/reports/:id/push"],
};
