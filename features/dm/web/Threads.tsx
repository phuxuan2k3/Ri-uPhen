import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ago } from "../../../core/time.ts";
import { Avatar } from "../../../core/web/Avatar.tsx";
import { ensureMe, meKey } from "../../../core/web/me.ts";
import { PushToggle } from "../../../core/web/PushToggle.tsx";
import { enablePush, pushState } from "../../../core/web/push.ts";
import { messageOf, request } from "../../../core/web/request.ts";
import type { ThreadRow } from "../shared.ts";

export function Threads() {
  const [data, setData] = useState<{ threads: ThreadRow[]; now: number } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    ensureMe()
      .then(async () => {
        setData(await request("GET", "/dm/threads", { token: meKey() }));
        if (pushState() === "on") enablePush().catch(() => { /* vẫn còn cái chuông trong app */ });
      })
      .catch((err) => setError(messageOf(err)));
  }, []);

  return (
    <>
      <h1>Nhắn riêng</h1>
      <PushToggle label="Báo về máy khi có người nhắn" iphone="iPhone chỉ báo được khi mở từ màn hình chính: bấm Chia sẻ, chọn Thêm vào MH chính rồi mở Rieuphen từ đó." />
      {error && <p role="alert" className="mt-3 text-red">{error}</p>}
      {data && !data.threads.length && <p className="sheet mt-4">Chưa nhắn ai. Thấy ảnh ai trong app thì bấm vào để xin nhắn riêng.</p>}
      {!!data?.threads.length && (
        <ul className="sheet mt-4 divide-y divide-line py-1">
          {data.threads.map((t) => (
            <li key={t.id}>
              <Link data-track="dm-mo" href={`/dm/${t.id}`} className="flex min-h-14 items-center gap-3 py-2">
                <Avatar person={t.id} name={t.name} rev={t.avatar} />{/* cả dòng là link, khỏi bấm riêng vào ảnh */}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{t.name}</span>
                  <span className="block truncate text-sm text-soft">{t.state === "asked" ? "Muốn nhắn riêng với bạn" : t.state === "waiting" ? "Đang đợi họ đồng ý" : t.text ? <>{t.mine && "Bạn: "}{t.text}</> : "Nhắn được rồi đó"}</span>
                </span>
                <span className="shrink-0 text-sm text-soft">{ago(data.now - t.at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-sm text-soft">Tin tự xóa sau 7 ngày.</p>
    </>
  );
}
