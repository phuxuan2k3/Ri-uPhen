import { TapMedia } from "../../../core/web/TapMedia.tsx";
import type { MediaKind } from "../shared.ts";

/** Phần kèm của một câu: có cả ảnh lẫn ghi âm thì mỗi thứ một nút. */
export const Attachments = ({ id, media, token }: { id: string; media: MediaKind; token: string }) => (
  <>
    {(media === "photo" || media === "both") && <div className="mt-2"><TapMedia url={`/api/ask/questions/${id}/media?kind=photo`} kind="photo" token={token} code="ask-xem" alt="Ảnh kèm câu hỏi" /></div>}
    {(media === "audio" || media === "both") && <div className="mt-2"><TapMedia url={`/api/ask/questions/${id}/media?kind=audio`} kind="audio" token={token} code="ask-xem" alt="" /></div>}
  </>
);
