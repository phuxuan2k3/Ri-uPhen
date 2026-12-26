import { Fragment, useEffect, useState } from "react";
import { messageOf, request } from "../../../core/web/request.ts";
import { RAW_PAGE, type RawRow } from "../shared.ts";
import { OS_NAME, PLACE_NAME, type Filter } from "./analyze.ts";

const time = (ms: number) => new Date(ms).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const cell = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
const COLUMNS: [string, (r: RawRow) => string | number][] = [
  ["id", (r) => r.id], ["started_at", (r) => new Date(r.startedAt).toISOString()], ["os", (r) => r.os], ["place", (r) => r.place], ["weight", (r) => r.weight], ["sends", (r) => r.sends],
  ...(["width", "net", "theme", "visit", "days", "load", "age"] as const).map((k): [string, (r: RawRow) => string | number] => [k, (r) => r.info[k] ?? ""]),
  ["steps", (r) => JSON.stringify(r.steps)], ["marks", (r) => JSON.stringify(r.marks)],
];

/** Cột hiện trên màn hình: giờ đọc được đứng đầu, chuỗi bước rút gọn, còn lại y như file CSV. */
const SHOWN: typeof COLUMNS = [
  ["Giờ", (r) => time(r.startedAt)], ["Máy", (r) => OS_NAME[r.os] ?? r.os], ["Mở trong", (r) => PLACE_NAME[r.place] ?? r.place], ["Số bước", (r) => r.steps.length],
  ["steps", (r) => r.steps.map(([, code]) => code).join("  ")],
  ...COLUMNS.filter(([name]) => !["id", "started_at", "os", "place", "steps", "marks"].includes(name)), ["id", (r) => r.id],
];

/** Đúng những gì bảng đang giữ, không diễn giải. */
export function Raw({ filter, token }: { filter: Filter; token: string }) {
  const [rows, setRows] = useState<RawRow[]>([]);
  const [more, setMore] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState("");
  const page = (last?: RawRow) => request<RawRow[]>("GET", `/insight/raw?${new URLSearchParams({ ...filter, after: last ? `${last.startedAt}.${last.id}` : "" })}`, { token });

  async function run(name: string, work: () => Promise<void>) {
    setBusy(name);
    setError("");
    try { await work(); } catch (err) { setError(messageOf(err)); }
    setBusy("");
  }
  const next = () => run("xem", async () => {
    const got = await page(rows.at(-1));
    setRows((old) => [...old, ...got]);
    setMore(got.length === RAW_PAGE);
  });
  const download = () => run("tai", async () => {
    const all: RawRow[] = [];
    for (let got = await page(); ; got = await page(all.at(-1))) { all.push(...got); if (got.length < RAW_PAGE) break; }
    const text = [COLUMNS.map(([name]) => name).join(","), ...all.map((r) => COLUMNS.map(([, get]) => cell(get(r))).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: "soi-du-lieu-tho.csv" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });
  useEffect(() => {
    let active = true; // đổi bộ lọc thì bỏ kết quả cũ
    page().then((got) => { if (active) { setRows(got); setMore(got.length === RAW_PAGE); setBusy(""); } }, (err) => { if (active) { setError(messageOf(err)); setBusy(""); } });
    setBusy("xem");
    return () => { active = false; };
  }, []);

  return (
    <section id="tho" className="scroll-mt-16">
      <div className="mt-10 flex items-center justify-between gap-3">
        <h2>Dữ liệu thô</h2>
        <button className="press min-h-11 shrink-0 rounded-xl bg-tint px-4 font-semibold text-ink" disabled={!!busy || !rows.length} onClick={download}>{busy === "tai" ? "Đang gom…" : "Tải CSV"}</button>
      </div>
      <p className="mt-1 text-soft">30 ngày qua, theo bộ lọc ở đầu trang. Chạm vào giờ để xem từng bước.</p>
      <p role="alert" className="text-red">{error}</p>
      {rows.length > 0 && (
        // Kéo ngang trong bảng thì đừng tính là vuốt lùi trang
        <div className="sheet mt-3 max-h-[70dvh] overflow-auto overscroll-contain p-0" onTouchStart={(e) => e.stopPropagation()}>
          <table className="w-max text-left text-sm tabular-nums">
            <thead className="sticky top-0 z-1 bg-surface">
              <tr>{SHOWN.map(([name]) => <th key={name} scope="col" className="border-b border-line px-3 py-2.5 font-semibold whitespace-nowrap text-ink">{name}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Fragment key={r.id}>
                  <tr className="cursor-pointer border-b border-line" onClick={() => setOpen(open === r.id ? "" : r.id)}>
                    {SHOWN.map(([name, get], i) => (
                      <td key={name} className="h-11 max-w-64 truncate px-3 whitespace-nowrap">
                        {i ? get(r) : <button aria-expanded={open === r.id} className="min-h-11 font-semibold text-ink underline underline-offset-4">{get(r)}</button>}
                      </td>
                    ))}
                  </tr>
                  {open === r.id && (
                    <tr className="border-b border-line bg-tint">
                      <td colSpan={SHOWN.length} className="p-0">
                        <pre className="sticky left-0 w-[min(100vw-2.5rem,34rem)] px-3 py-3 font-mono text-xs break-all whitespace-pre-wrap">
                          {[...r.steps.map(([t, code]) => `${(t / 10).toFixed(1).padStart(6)}s  ${code}`), "", ...Object.entries(r.marks).map(([k, v]) => `${k} = ${v}`)].join("\n")}
                        </pre>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!busy && !error && !rows.length && <p className="sheet mt-3">Chưa có phiên nào hợp với bộ lọc này.</p>}
      {busy === "xem" && <p role="status" className="mt-3 text-soft">Đang lấy…</p>}
      {more && rows.length > 0 && busy !== "xem" && <button className="link mt-3" disabled={!!busy} onClick={next}>Xem thêm</button>}
    </section>
  );
}
