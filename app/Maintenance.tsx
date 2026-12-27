import { useState } from "react";
import { Link } from "wouter";
import type { WebFeature } from "../core/web/feature.ts";
import { messageOf, request } from "../core/web/request.ts";

export function Closed({ app }: { app: WebFeature }) {
  return (
    <>
      <h1>{app.name} đang bảo trì</h1>
      <p className="mt-2 text-lg">Lát quay lại nha. Đồ của bạn vẫn còn.</p>
      <Link href="/" className="btn-main mt-6">Về màn hình chính</Link>
    </>
  );
}

/** Mục bảo trì trong trang /admin: bật tắt từng app. token là khóa đã mở được trang. */
export function Switches({ apps, off, token, onChange }: { apps: WebFeature[]; off: string[]; token: string; onChange: (off: string[]) => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  async function toggle(id: string) {
    setError("");
    setBusy(id);
    try {
      onChange((await request<{ off: string[] }>("POST", "/maintenance", { data: { app: id, off: !off.includes(id) }, token })).off);
    } catch (err) {
      setError(messageOf(err));
    }
    setBusy("");
  }

  return (
    <section className="mb-10">
      <h1>Bảo trì</h1>
      <p className="mt-1 text-soft">Máy người khác thấy sau tối đa khoảng một phút.</p>
      <p role="alert" className="text-red">{error}</p>
      <ul className="sheet mt-2 divide-y divide-line py-1">
        {apps.map((app) => {
          const id = app.insight!.id, down = off.includes(id);
          return (
            <li key={id} className="flex min-h-16 items-center justify-between gap-3">
              <span><span className="block font-semibold">{app.name}</span><span className={down ? "text-red" : "text-green"}>{down ? "Đang bảo trì" : "Đang chạy"}</span></span>
              <button className={down ? "btn-main" : "btn-line"} disabled={busy === id} aria-label={`${down ? "Mở lại" : "Bảo trì"} ${app.name}`} onClick={() => toggle(id)}>{down ? "Mở lại" : "Bảo trì"}</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
