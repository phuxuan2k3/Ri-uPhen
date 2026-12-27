import type { Insight } from "../../core/insight.ts";

export const insight: Insight = {
  id: "dm",
  name: "Nhắn Riêng",
  screens: { "/dm": "Các cuộc nhắn", "/dm/:id": "Một cuộc nhắn" },
  ends: ["/dm/:id"],
  events: { "dm-mo": "Mở một cuộc nhắn", "dm-gui": "Gửi tin riêng", "dm-chan": "Chặn hoặc bỏ chặn", "dm-tin": "Mở một tin", "dm-anh": "Bấm vào ảnh ai đó", "dm-xin": "Gửi yêu cầu nhắn riêng", "dm-dong-y": "Đồng ý nhắn riêng", "dm-tu-choi": "Từ chối nhắn riêng" },
  api: ["/dm/threads", "/dm/with/:id", "/dm/blocks/:id", "/dm/requests/:id", "/dm/push", "/dm/inbox"],
};
