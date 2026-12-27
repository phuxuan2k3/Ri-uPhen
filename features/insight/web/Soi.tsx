import { useEffect, useMemo, useState, type ReactNode } from "react";
import { bareInsight, FRAME, type Insight } from "../../../core/insight.ts";
import type { WebFeature } from "../../../core/web/feature.ts";
import { ApiError, messageOf, request } from "../../../core/web/request.ts";
import { load, save } from "../../../core/web/storage.ts";
import { ownerMachine } from "../../../core/web/track.ts";
import { ENOUGH, MILESTONES } from "../content/rules.ts";
import type { Report, SessionRow } from "../shared.ts";
import { count, daily, findIssues, funnelsOf, percent, rateOf, returnsOf, todayOf, type Filter, type Issue, type Today } from "./analyze.ts";
import { Bars } from "./Bars.tsx";
import { Raw } from "./Raw.tsx";
import { Trail } from "./Trail.tsx";

const KEY = "insight:key";

/** Trang của chủ app: tuần này sửa gì. Không có link nào dẫn tới. */
export default function Soi({ features, tools }: { features: WebFeature[]; tools?: (key: string) => ReactNode }) {
  const apps = useMemo(() => [FRAME, ...features.map((f) => f.insight ?? bareInsight(f.path, f.name))], [features]);
  const [key, setKey] = useState(() => load(KEY, ""));
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function open(next: string) {
    // Header chỉ chở được chữ không dấu, mà khóa thì cũng vậy
    if (!/^[\x21-\x7e]+$/.test(next)) return setError("Khóa không có dấu và khoảng trắng.");
    setBusy(true);
    setError("");
    try {
      setReport(await request<Report>("GET", "/insight/report", { token: next }));
      setKey(next);
      save(KEY, next);
      ownerMachine(); // máy của chủ app thì không tính vào số liệu
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiError && err.status === 401) { save(KEY, null); setKey(""); }
    }
    setBusy(false);
  }
  useEffect(() => {
    document.title = "Quản trị";
    if (key) void open(key);
  }, []);

  if (report) return <>{tools?.(key)}<Board report={report} apps={apps} token={key} /></>;
  return (
    <>
      <h1>Quản trị</h1>
      <form className="sheet mt-4" onSubmit={(e) => { e.preventDefault(); void open(String(new FormData(e.currentTarget).get("key") ?? "").trim()); }}>
        <label htmlFor="key" className="font-semibold">Khóa</label>
        <input id="key" name="key" type="password" autoComplete="current-password" autoCapitalize="none" className="field mt-2" />
        <p role="alert" className="mt-1 min-h-6 text-red">{error}</p>
        <button className="btn-main mt-2 w-full" disabled={busy}>{busy ? "Đang mở…" : "Mở"}</button>
      </form>
    </>
  );
}

function Board({ report, apps, token }: { report: Report; apps: Insight[]; token: string }) {
  const [filter, setFilter] = useState<Filter>({ app: "", os: "", place: "" });
  const issues = useMemo(() => findIssues(report, apps, filter), [report, apps, filter]);
  const funnels = useMemo(() => funnelsOf(report, apps, filter), [report, apps, filter]);
  const returns = useMemo(() => returnsOf(report, apps, filter), [report, apps, filter]);
  const bad = issues.filter((i) => i.status === "sua").length;
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <>
      <h2>Tuần này sửa gì?</h2>
      <p className="mt-1 text-soft">Số liệu 7 ngày qua, tính cả hôm nay.</p>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <Choose label="App" value={filter.app} onChange={(app) => setFilter({ ...filter, app })} options={[["", "Mọi app"], ...apps.map((a): [string, string] => [a.id, a.name])]} />
        <Choose label="Máy" value={filter.os} onChange={(os) => setFilter({ ...filter, os })} options={[["", "Mọi máy"], ["android", "Android"], ["iphone", "iPhone"], ["khac", "Khác"]]} />
        <Choose label="Mở trong" value={filter.place} onChange={(place) => setFilter({ ...filter, place })}
          options={[["", "Mọi nơi"], ["web", "Trình duyệt"], ["zalo", "Zalo"], ["facebook", "Facebook"], ["tiktok", "TikTok"], ["khac", "App khác"]]} />
      </div>

      <TodayTiles now={todayOf(report.days[report.today] ?? [], apps, filter)} then={todayOf(report.sameTime, apps, filter)} />
      <div className="flex flex-wrap gap-x-3 min-[360px]:gap-x-5">
        {[["pheu", "Phễu"], ["bo-do", "Bỏ dở"], ["quay-lai", "Quay lại"], ["ngay", "Từng ngày"], ["tho", "Dữ liệu thô"]].map(([id, name]) => (
          <button key={id} className="link" onClick={() => jump(id!)}>{name}</button>
        ))}
      </div>

      <h2 className="mt-4">Chỗ đáng sửa</h2>
      <p className="mt-1 text-soft">
        {issues.length ? `${count(issues.length)} chỗ, nặng xếp trước${bad ? `, ${count(bad)} chỗ vượt ngưỡng` : ""}. Chạm để xem số liệu.` : "Chưa có phiên nào trong 7 ngày qua hợp với bộ lọc này."}
      </p>
      {issues.length > 0 && (
        <ol className="sheet mt-3 divide-y divide-line px-4 py-0">
          {issues.map((issue, i) => <IssueRow key={issue.key} issue={issue} rank={i + 1} report={report} apps={apps} filter={filter} token={token} />)}
        </ol>
      )}

      <Funnels funnels={funnels} />

      <h2 id="bo-do" className="mt-10 scroll-mt-16">Lượt bỏ dở gần đây</h2>
      <p className="mt-1 text-soft">Đi vào phễu rồi thoát giữa chừng. Chỉ có mã nút và thời gian.</p>
      <Dropped apps={apps} filter={filter} token={token} />

      <h2 id="quay-lai" className="mt-10 scroll-mt-16">App nào giữ chân?</h2>
      <p className="mt-1 text-soft">Theo app dùng lần đầu, 28 ngày qua.</p>
      <table className="sheet mt-3 block px-4 py-1 text-left">
        <tbody className="block divide-y divide-line">
          {returns.length ? returns.map((r) => (
            <tr key={r.name} className="block py-3">
              <th scope="row" className="block font-semibold text-ink">{r.name}</th>
              <td className="block"><Back name="Quay lại trong tuần đầu" {...r.after1} /></td>
              <td className="block"><Back name="Quay lại tuần thứ hai" {...r.after7} /></td>
            </tr>
          )) : <tr className="block py-3"><td>Khung chung không tính phần này.</td></tr>}
        </tbody>
      </table>

      <Days report={report} apps={apps} filter={filter} />

      <Raw key={`${filter.app}|${filter.os}|${filter.place}`} filter={filter} token={token} />
    </>
  );
}

const Back = ({ name, hit, seen }: { name: string; hit: number; seen: number }) => (
  <span className="flex justify-between gap-3">
    <span>{name}</span>
    <span className="text-right tabular-nums">{seen >= ENOUGH ? <b className="font-semibold">{percent(hit / seen)}</b> : "chưa đủ số liệu"} <span className="block text-sm text-soft">{count(hit)} trong {count(seen)} máy</span></span>
  </span>
);

function Choose(props: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return (
    // appearance-none: Safari vẽ ô chọn riêng của nó, thấp hơn vùng chạm 44px
    <span className="relative block min-w-0">
      <select aria-label={props.label} value={props.value} onChange={(e) => props.onChange(e.target.value)}
        className={`min-h-11 w-full appearance-none truncate rounded-xl border-2 bg-surface pr-4 pl-1 min-[360px]:pr-6 min-[360px]:pl-2.5 text-base text-ink ${props.value ? "border-ink font-semibold" : "border-line"}`}>
        {props.options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
      <svg viewBox="0 0 12 12" aria-hidden className="pointer-events-none absolute top-1/2 right-1.5 size-2.5 -translate-y-1/2 text-ink" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 4l4 4 4-4" /></svg>
    </span>
  );
}

// ----- Hôm nay -----

function TodayTiles({ now, then }: { now: Today; then: Today }) {
  const rate = (r: number | null) => (r === null ? "–" : percent(r));
  const viral = (k: number | null) => (k === null ? "–" : k.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
  const tiles: [string, string, string][] = [
    ["Lượt mở", count(now.opens), count(then.opens)],
    ["Người tạo", count(now.makers), count(then.makers)],
    ["Mỗi người kéo thêm", viral(now.viral), viral(then.viral)],
    ["Thoát trong 10 giây", rate(now.quick), rate(then.quick)],
  ];
  return (
    <section className="mt-5">
      <h2 className="text-lg">Hôm nay</h2>
      <dl className="sheet mt-2 grid grid-cols-2 gap-x-4 gap-y-3 p-4">
        {tiles.map(([name, value, old]) => (
          <div key={name} className="flex flex-col">
            <dt className="text-sm text-soft">{name}</dt>
            <dd className="text-2xl font-bold text-ink">{value}</dd>
            <dd className="text-sm text-soft">tuần trước {old}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1 text-sm text-soft">So với đúng ngày này tuần trước, tính tới cùng giờ.</p>
    </section>
  );
}

// ----- Chỗ đáng sửa -----

const TAG: Record<Issue["status"], [string, string]> = {
  sua: ["Nên sửa", "bg-danger text-white"],
  it: ["Chưa đủ số liệu", "bg-tint text-text"],
  nhe: ["Dưới ngưỡng", "bg-tint text-text"],
};

/** Thanh tỉ lệ, vạch đứng là ngưỡng. */
function Meter({ rate, over, strong }: { rate: number; over?: number; strong: boolean }) {
  return (
    <span aria-hidden className="relative block h-2 rounded-full bg-line">
      {rate > 0 && <span className={`block h-full min-w-1 rounded-full ${strong ? "bg-red" : "bg-soft"}`} style={{ width: `${Math.min(100, rate * 100)}%` }} />}
      {over !== undefined && over < 1 && <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${over * 100}%` }} />}
    </span>
  );
}

function IssueRow({ issue: x, rank, report, apps, filter, token }: { issue: Issue; rank: number; report: Report; apps: Insight[]; filter: Filter; token: string }) {
  const [open, setOpen] = useState(false);
  const [tag, color] = TAG[x.status];
  const worst = x.groups[0];
  return (
    <li>
      <details onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="block cursor-pointer list-none py-4 [&::-webkit-details-marker]:hidden">
          <span className="flex items-start gap-3">
            <span className="min-w-6 text-lg font-bold text-ink tabular-nums">{rank}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0 font-semibold break-words text-ink">{x.title}</span>
                <span className={`text-lg leading-6 font-bold tabular-nums ${x.status === "sua" ? "text-red" : "text-ink"}`}>{percent(x.rate)}</span>
              </span>
              <span className="mt-2 block"><Meter rate={x.rate} over={x.over} strong={x.status === "sua"} /></span>
              <span className="mt-2 block text-sm">{x.line}{x.before === null ? "" : `, tuần trước ${percent(x.before)}`}</span>
              {worst && worst.hit > 0 && <span className="block text-sm">Nhiều nhất: {worst.name}, {count(worst.hit)} phiên ({percent(worst.hit / worst.seen)})</span>}
              {x.status !== "nhe" && <span className="mt-1.5 block"><b className="font-semibold text-ink">Thử:</b> {x.tip}</span>}
              <span className="mt-2 flex items-center justify-between gap-3 text-sm">
                <span className={`rounded-lg px-2 py-0.5 font-semibold ${color}`}>{tag}</span>
                <span className="font-semibold text-ink underline underline-offset-4">{open ? "Thu lại" : "Xem số liệu"}</span>
              </span>
            </span>
          </span>
        </summary>
        {open && <Evidence issue={x} report={report} apps={apps} filter={filter} token={token} />}
      </details>
    </li>
  );
}

function Evidence({ issue: x, report, apps, filter, token }: { issue: Issue; report: Report; apps: Insight[]; filter: Filter; token: string }) {
  const facts = [
    ...x.facts,
    `Ngưỡng nên sửa là ${percent(x.over)}${x.seen < ENOUGH ? `, nhưng mới có ${count(x.seen)} phiên, cần ${ENOUGH} mới kết luận` : ""}`,
    `Nặng ${count(x.score)} điểm: số phiên bị × ${percent(x.extra)} rơi thêm so với trung bình${x.near > 1 ? ` × ${x.near.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} vì gần lúc chia sẻ` : ""}`,
  ];
  return (
    <div className="space-y-5 pb-5">
      {x.status === "nhe" && <p><b className="font-semibold text-ink">Thử:</b> {x.tip}</p>}
      <ul className="list-disc space-y-1 pl-5 text-sm">{facts.map((f) => <li key={f}>{f}.</li>)}</ul>
      <div>
        <h3 className="font-semibold text-ink">Từng ngày</h3>
        <Bars points={daily(report, (t) => rateOf(t, filter, x.mark, x.base))} format={percent} />
      </div>
      <div>
        <h3 className="font-semibold text-ink">Máy nào bị</h3>
        <ul className="mt-1 space-y-2 text-sm">
          {x.groups.map((g) => (
            <li key={g.name}>
              <span className="flex justify-between gap-3"><span>{g.name}</span><span className="tabular-nums">{count(g.hit)}/{count(g.seen)}, {percent(g.hit / g.seen)}</span></span>
              <span className="mt-1 block"><Meter rate={g.hit / g.seen} strong={false} /></span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="font-semibold text-ink">Các phiên bị, mới nhất trước</h3>
        {/* Lỗi thì xem mọi phiên gặp, kể cả phiên không thoát */}
        <Sessions mark={x.mark.startsWith("eo:") ? x.base : x.mark} apps={apps} filter={filter} token={token} />
      </div>
    </div>
  );
}

function Sessions({ mark, apps, filter, token, empty = "Chi tiết các phiên này đã được dọn." }: { mark: string; apps: Insight[]; filter: Filter; token: string; empty?: string }) {
  const [rows, setRows] = useState<SessionRow[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setRows(null);
    setError("");
    request<SessionRow[]>("GET", `/insight/sessions?${new URLSearchParams({ mark, os: filter.os, place: filter.place })}`, { token })
      .then((r) => active && setRows(r), (err) => active && setError(messageOf(err)));
    return () => { active = false; };
  }, [mark, filter.os, filter.place, token]);
  if (error) return <p role="alert" className="text-red">{error}</p>;
  if (!rows) return <p role="status" className="text-soft">Đang lấy…</p>;
  if (!rows.length) return <p className="text-soft">{empty}</p>;
  return <ul className="divide-y divide-line">{rows.map((row, i) => <Trail key={i} row={row} apps={apps} />)}</ul>;
}

function Dropped({ apps, filter, token }: { apps: Insight[]; filter: Filter; token: string }) {
  const choices = apps.filter((a) => a.funnels?.length);
  const [picked, setPicked] = useState(choices[0]?.id ?? "");
  const id = filter.app || picked;
  return (
    <div className="mt-3">
      {!filter.app && choices.length > 1 && <Choose label="Lượt bỏ dở của app" value={picked} onChange={setPicked} options={choices.map((a) => [a.id, a.name])} />}
      <div className="sheet mt-2 px-4 py-0"><Sessions mark={`drop:${id}`} apps={apps} filter={filter} token={token} empty="Chưa có lượt nào bỏ dở." /></div>
    </div>
  );
}

// ----- Phễu -----

function Funnels({ funnels }: { funnels: ReturnType<typeof funnelsOf> }) {
  return (
    <section id="pheu" className="scroll-mt-16">
      <h2 className="mt-10">Phễu</h2>
      <p className="mt-1 text-soft">Mỗi dòng là số phiên còn đi tới bước đó.</p>
      {funnels.length === 0 && <p className="sheet mt-3">App này chưa khai phễu.</p>}
      {funnels.map(({ id, name, app, steps }) => {
        const start = steps[0]!.sessions;
        const lost = steps.map((s, i) => (i ? steps[i - 1]!.sessions - s.sessions : 0)), most = Math.max(...lost);
        return (
          <div key={id} className="sheet mt-3 p-4">
            <h3 className="font-semibold text-ink">{name} <span className="font-normal text-soft">({app})</span></h3>
            {start < ENOUGH && start > 0 && <p className="text-sm text-soft">Chưa đủ số liệu: mới {count(start)} phiên, cần {ENOUGH}.</p>}
            {start === 0 ? <p className="text-soft">Chưa có phiên nào.</p> : <ol className="mt-3 space-y-3">
              {steps.map((s, i) => {
                const before = i ? steps[i - 1]!.sessions : 0;
                return (
                  <li key={s.name}>
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0">{s.name}</span>
                      <span className="shrink-0 tabular-nums"><b className="font-semibold text-ink">{count(s.sessions)}</b>{start > 0 && i > 0 && <span className="text-sm text-soft"> {percent(s.sessions / start)}</span>}</span>
                    </span>
                    <span aria-hidden className="mt-1 block h-3 rounded-r bg-line"><span className="block h-full rounded-r bg-ink" style={{ width: `${start ? (s.sessions / start) * 100 : 0}%` }} /></span>
                    {i > 0 && before > 0 && lost[i]! > 0 && <span className={`text-sm ${lost[i] === most ? "font-semibold text-red" : "text-soft"}`}>Rơi {count(lost[i]!)} phiên, {percent(lost[i]! / before)}</span>}
                  </li>
                );
              })}
            </ol>}
          </div>
        );
      })}
    </section>
  );
}

// ----- Từng ngày -----

function Days({ report, apps, filter }: { report: Report; apps: Insight[]; filter: Filter }) {
  const [what, setWhat] = useState<"opens" | "makers" | "viral" | "quick">("opens");
  const format: (value: number) => ReactNode & string = what === "quick" ? percent : what === "viral" ? (v) => v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) : count;
  return (
    <section id="ngay" className="scroll-mt-16">
      <h2 className="mt-10">Từng ngày</h2>
      <div className="mt-3 max-w-64"><Choose label="Số cần xem" value={what} onChange={(v) => setWhat(v as typeof what)}
        options={[["opens", "Lượt mở"], ["makers", "Người tạo"], ["viral", "Mỗi người kéo thêm"], ["quick", "Thoát trong 10 giây"]]} /></div>
      <div className="sheet mt-3 p-4"><Bars points={daily(report, (t) => (t.length ? todayOf(t, apps, filter)[what] : null))} format={format} /></div>
      <h3 className="mt-4 font-semibold text-ink">Các mốc đã sửa</h3>
      <ul className="mt-1 text-sm">{MILESTONES.map((m) => <li key={m.day + m.what}>{m.day.split("-").reverse().slice(0, 2).join("/")}: {m.what}</li>)}</ul>
    </section>
  );
}
