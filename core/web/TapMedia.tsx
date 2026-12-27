import { useEffect, useState } from "react";

/** Ảnh hoặc ghi âm người khác gửi: che lại, chạm mới tải. Tải bằng fetch để gửi kèm được mã của máy. */
export function TapMedia({ url: from, kind, token, code, alt }: { url: string; kind: "photo" | "audio"; token: string; code: string; alt: string }) {
  const [url, setUrl] = useState("");
  const [state, setState] = useState<"" | "busy" | "failed">("");
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  async function open() {
    setState("busy");
    try {
      const res = await fetch(from, { headers: { "X-Owner-Token": token } });
      if (!res.ok) throw new Error();
      setUrl(URL.createObjectURL(await res.blob()));
      setState("");
    } catch { setState("failed"); }
  }

  if (url) return kind === "photo"
    ? <img src={url} alt={alt} className="max-h-80 w-full rounded-xl object-contain" />
    : <audio src={url} controls autoPlay className="w-full min-w-60" />;
  return (
    <button type="button" data-track={code} className="press min-h-12 w-full rounded-xl bg-tint px-4 font-semibold text-ink" disabled={state === "busy"} onClick={open}>
      {state === "busy" ? "Đang tải…" : state === "failed" ? "Chưa tải được, chạm để thử lại" : kind === "photo" ? "Chạm để xem ảnh" : "Chạm để nghe"}
    </button>
  );
}
