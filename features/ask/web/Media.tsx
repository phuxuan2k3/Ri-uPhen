import { useEffect, useState } from "react";
import type { MediaKind } from "../shared.ts";

/** Ảnh hoặc ghi âm của người lạ: che lại, chạm mới tải. Tải bằng fetch để gửi kèm được mã chủ hộp. */
export function Media({ id, kind, token }: { id: string; kind: Exclude<MediaKind, "">; token: string }) {
  const [url, setUrl] = useState("");
  const [state, setState] = useState<"" | "busy" | "failed">("");
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  async function open() {
    setState("busy");
    try {
      const res = await fetch(`/api/ask/questions/${id}/media`, { headers: { "X-Owner-Token": token } });
      if (!res.ok) throw new Error();
      setUrl(URL.createObjectURL(await res.blob()));
      setState("");
    } catch { setState("failed"); }
  }

  if (url) return kind === "photo"
    ? <img src={url} alt="Ảnh kèm câu hỏi" className="mt-2 max-h-80 w-full rounded-xl object-contain" />
    : <audio src={url} controls autoPlay className="mt-2 w-full" />;
  return (
    <button data-track="ask-xem" className="press mt-2 min-h-12 w-full rounded-xl bg-tint px-4 font-semibold text-ink" disabled={state === "busy"} onClick={open}>
      {state === "busy" ? "Đang tải…" : state === "failed" ? "Chưa tải được, chạm để thử lại" : kind === "photo" ? "Chạm để xem ảnh" : "Chạm để nghe"}
    </button>
  );
}
