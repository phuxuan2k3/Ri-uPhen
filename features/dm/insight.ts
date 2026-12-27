import type { Insight } from "../../core/insight.ts";

export const insight: Insight = {
  id: "dm",
  name: "DM",
  screens: { "/dm": "Các cuộc nhắn", "/dm/:id": "Một cuộc nhắn" },
  ends: ["/dm/:id"],
  events: { "dm-mo": "Mở một cuộc nhắn", "dm-mo-tin": "Mở một tin để thả cảm xúc", "dm-tha": "Thả cảm xúc trong DM", "dm-tra-loi": "Trả lời một tin", "dm-bo-tra-loi": "Thôi trả lời", "dm-gui": "Gửi DM", "dm-anh-gui": "Thêm ảnh vào DM", "dm-ghi": "Ghi âm trong DM", "dm-bo": "Bỏ ảnh hoặc ghi âm", "dm-xem": "Xem ảnh hoặc nghe", "dm-chan": "Chặn hoặc bỏ chặn", "dm-tin": "Mở một tin", "dm-anh": "Bấm vào ảnh ai đó", "dm-xin": "Bấm Gửi DM ở ảnh", "dm-dong-y": "Đồng ý nhận DM", "dm-tu-choi": "Từ chối DM" },
  api: ["/dm/threads", "/dm/with/:id", "/dm/blocks/:id", "/dm/requests/:id", "/dm/push", "/dm/inbox", "/dm/media", "/dm/react/:id", "/dm/media/:id"],
};
