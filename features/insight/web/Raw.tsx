import { useEffect, useState } from "react";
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

/** Đúng những gì bảng đang giữ, không diễn giải. */
export function Raw({ filter, token }: { filter: Filter; token: string }) {
  const [rows, setRows] = useState<RawRow[]>([]);
  const [more, setMore] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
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
      <h2 className="mt-10">Dữ liệu thô</h2>
      <p className="mt-1 text-soft">Từng phiên trong 30 ngày, mới nhất trước, theo bộ lọc ở đầu trang.</p>
      <button className="press mt-3 min-h-11 rounded-xl bg-tint px-5 font-semibold text-ink" disabled={!!busy || !rows.length} onClick={download}>{busy === "tai" ? "Đang gom…" : "Tải file CSV"}</button>
      <p role="alert" className="text-red">{error}</p>
      {rows.length > 0 && (
        <ul className="sheet mt-3 divide-y divide-line px-4 py-0">
          {rows.map((r) => (
            <li key={r.id}>
              <details>
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-2.5 text-sm [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0"><span className="block font-semibold text-ink tabular-nums">{time(r.startedAt)}</span>{OS_NAME[r.os]}, {PLACE_NAME[r.place]}</span>
                  <span className="shrink-0 tabular-nums">{r.steps.length} bước</span>
                </summary>
                <pre className="pb-4 font-mono text-xs break-all whitespace-pre-wrap">
                  {[`id ${r.id}`, `weight ${r.weight}, sends ${r.sends}`, JSON.stringify(r.info), "", ...r.steps.map(([t, code]) => `${(t / 10).toFixed(1).padStart(6)}s  ${code}`), "", ...Object.entries(r.marks).map(([k, v]) => `${k} = ${v}`)].join("\n")}
                </pre>
              </details>
            </li>
          ))}
        </ul>
      )}
      {!busy && !error && !rows.length && <p className="sheet mt-3">Chưa có phiên nào hợp với bộ lọc này.</p>}
      {busy === "xem" && <p role="status" className="mt-3 text-soft">Đang lấy…</p>}
      {more && rows.length > 0 && busy !== "xem" && <button className="link mt-3" disabled={!!busy} onClick={next}>Xem thêm</button>}
    </section>
  );
}
