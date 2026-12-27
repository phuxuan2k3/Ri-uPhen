import { ensureMe, meKey } from "../../../core/web/me.ts";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { textProblem, cleanText } from "../../../core/text.ts";
import { haptic } from "../../../core/web/feel.ts";
import { loadName, nextName, saveName } from "../../../core/web/name.ts";
import { messageOf, request } from "../../../core/web/request.ts";
import { useScreens } from "../../../core/web/screens.ts";
import { SlideList } from "../../../core/web/SlideList.tsx";
import { track } from "../../../core/web/track.ts";
import { KINDS, TEMPLATES, type Kind } from "../content/templates.ts";
import { closeLeads, defaultLead, fromVnInput, HOUR, LIMITS, parsePlan, quickDays, span, toVnInput, vnLabel, vnMidnight } from "../shared.ts";
import { useInbox } from "./inbox.ts";
import { Bar, Leaf } from "./parts.tsx";
import { loadDraft, ownedPlans, rememberPlan, saveDraft, type Draft } from "./store.ts";

type Screen = "kind" | "when" | "where";

/** Màn đầu của app và hai bước tạo kèo: mấy giờ, rồi ở đâu. */
export function Create() {
  const source = new URLSearchParams(useSearch()).get("from") ?? undefined;
  const [draft, setDraft] = useState(() => {
    const old = loadDraft();
    return old && { ...old, times: old.times.filter((t) => t > Date.now()) };
  });
  const screens = useScreens<Screen>(() => "kind", () => { /* mỗi bước tự giữ lỗi của nó */ });
  const screen = draft ? screens.screen : "kind";
  const [name] = useState(() => {
    const known = loadName() || nextName();
    saveName(known);
    return known;
  });
  useEffect(() => { if (draft) saveDraft(draft); }, [draft]);
  useEffect(() => { window.scrollTo(0, 0); }, [screen]);

  function start(kind: Kind) {
    const { title, picked } = TEMPLATES[kind];
    const days = quickDays(Date.now());
    setDraft({ kind, title, times: picked.map(([day, hour]) => days[day]!.at + hour * HOUR).sort((a, b) => a - b), places: [""], source });
    screens.push("when");
  }

  const change = (patch: Partial<Draft>) => setDraft({ ...draft!, ...patch });
  return (
    <div key={screen} className={screens.motion === "back" ? "back" : screen === "kind" ? "" : "next"}>
      {screen === "kind" && <Kinds name={name} source={source} onPick={start} onResume={draft ? () => screens.push("when") : undefined} />}
      {screen === "when" && <When draft={draft!} change={change} onNext={() => screens.push("where")} />}
      {screen === "where" && <Where draft={draft!} change={change} name={name} leave={screens.collapse} />}
    </div>
  );
}

function Kinds({ name, source, onPick, onResume }: { name: string; source?: string; onPick: (kind: Kind) => void; onResume?: () => void }) {
  const { fresh } = useInbox();
  const mine = ownedPlans(); // đọc lại mỗi khi hộp tin đổi, vì kèo qua hạn bị gỡ khỏi danh sách
  return (
    <>
      <h1>Rủ gì đây?</h1>
      <p className="mt-1">Bạn đang là <b className="font-semibold">{name}</b>. <Link data-track="plan-doi-ten" href={`/${source ? `?from=${source}` : ""}`} className="link">Đổi tên</Link></p>
      <div className="mt-4">
        <SlideList items={KINDS} onPick={onPick}>
          {(kind) => (
            <span className={`slide-face flex w-full items-center rounded-xl px-4 ${kind === "nhau" ? "bg-brand py-5 text-on-brand" : "bg-tint py-3"}`}>
              <span className="slide-text flex-1">
                <span className={`block font-bold leading-snug ${kind === "nhau" ? "text-2xl" : "text-lg"}`}>{TEMPLATES[kind].label}</span>
                <span className={kind === "nhau" ? "" : "text-sm text-soft"}>{TEMPLATES[kind].hint}</span>
              </span>
            </span>
          )}
        </SlideList>
      </div>
      {onResume && <button data-track="plan-lam-tiep" className="link mt-3" onClick={onResume}>Làm tiếp kèo đang dở</button>}
      {mine.length > 0 && (
        <section className="mt-6">
          <h2>Kèo của bạn</h2>
          <ul className="sheet mt-2 divide-y divide-line py-1">
            {mine.map((p) => (
              <li key={p.id}>
                <Link data-track="plan-mo-cu" href={`/plan/${p.id}`} className="flex min-h-12 items-center justify-between gap-3">
                  <span className="min-w-0 truncate">{p.title}</span>
                  {fresh[p.id] && <span className="shrink-0 rounded-full bg-danger px-2.5 py-0.5 text-sm font-semibold text-white">{fresh[p.id]} mới</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

interface StepProps { draft: Draft; change: (patch: Partial<Draft>) => void }

function When({ draft, change, onNext }: StepProps & { onNext: () => void }) {
  const now = Date.now();
  const days = quickDays(now);
  const { hours } = TEMPLATES[draft.kind];
  const [day, setDay] = useState(() => Math.max(0, days.findIndex((d) => d.at === vnMidnight(draft.times[0] ?? 0))));
  const [custom, setCustom] = useState<string | null>(null);
  const [error, setError] = useState("");
  const title = useRef<HTMLInputElement>(null);
  const evening = hours.every((h) => h >= 17 || days[0]!.at + h * HOUR <= now); // hôm nay chỉ còn buổi tối

  const fail = (message: string) => { haptic("error"); setError(message); };
  function toggle(at: number) {
    setError("");
    if (draft.times.includes(at)) return change({ times: draft.times.filter((t) => t !== at) });
    if (draft.times.length >= LIMITS.times) return fail(`Tối đa ${LIMITS.times} mốc thôi, bỏ bớt một cái đi`);
    change({ times: [...draft.times, at].sort((a, b) => a - b) });
  }
  function addCustom() {
    const at = fromVnInput(custom ?? "");
    if (at === null || at <= now) return fail("Chọn một giờ chưa qua nhé");
    if (at > now + LIMITS.aheadDays * 24 * HOUR) return fail("Hẹn xa quá, trong 8 tuần tới thôi");
    if (!draft.times.includes(at)) toggle(at);
    if (draft.times.length < LIMITS.times) setCustom(null);
  }

  return (
    <>
      <h1>Hôm nào đi được?</h1>
      <label htmlFor="title" className="mt-4 block font-semibold">Tên kèo</label>
      <input id="title" ref={title} className="field mt-1" value={draft.title} maxLength={LIMITS.title} autoComplete="off" enterKeyHint="done" placeholder="Ăn bún riêu 5 tầng"
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onChange={(e) => { change({ title: e.target.value }); setError(""); }} />

      <div role="group" aria-label="Chọn ngày" className="mt-5 grid grid-cols-4 gap-2">
        {days.map((d, i) => {
          const count = draft.times.filter((t) => vnMidnight(t) === d.at).length;
          return (
            <button data-track="plan-ngay" key={d.at} aria-pressed={i === day} onClick={() => setDay(i)} aria-label={`${i ? d.label : evening ? "Tối nay" : "Hôm nay"}, ${vnLabel(d.at).slice(6)}${count ? `, đã chọn ${count} giờ` : ""}`}
              className={`press relative flex justify-center rounded-xl border-2 px-0.5 py-1 ${i === day ? "border-ink bg-tint" : "border-transparent"}`}>
              <Leaf fit at={d.at} label={i ? d.label : evening ? "Tối nay" : "Hôm nay"} />
              {count > 0 && <span key={count} className="pop absolute -top-2.5 -right-1.5 min-w-6 rounded-full border-2 border-paper bg-brand px-1 text-center text-sm leading-5 font-semibold text-on-brand">{count}</span>}
            </button>
          );
        })}
      </div>
      <div key={day} role="group" aria-label="Chọn giờ" className="enter mt-2 grid grid-cols-4 gap-2">
        {hours.map((h) => {
          const at = days[day]!.at + h * HOUR, on = draft.times.includes(at);
          return (
            <button data-track="plan-gio" key={h} aria-pressed={on} disabled={at <= now} onClick={() => toggle(at)}
              className={`press min-h-12 rounded-xl text-lg font-semibold tabular-nums ${on ? "bg-brand text-on-brand" : "bg-tint text-text"}`}>{h}:00</button>
          );
        })}
      </div>

      {custom === null
        ? <button data-track="plan-gio-khac" className="link mt-1" onClick={() => setCustom(toVnInput(days[1]!.at + 19 * HOUR))}>Ngày giờ khác</button>
        : (
          <div className="enter mt-3 flex flex-wrap gap-2">
            <input type="datetime-local" aria-label="Ngày giờ khác" className="field min-h-12 min-w-0 grow basis-52 appearance-none px-2.5 in-data-[theme=noel]:scheme-dark" value={custom}
              min={toVnInput(now)} max={toVnInput(now + LIMITS.aheadDays * 24 * HOUR)} onChange={(e) => { setCustom(e.target.value); setError(""); }} />
            <button data-track="plan-them-gio" className="btn-line grow px-4" onClick={addCustom}>Thêm</button>
          </div>
        )}
      {new Date().getTimezoneOffset() !== -420 && <p className="text-sm text-soft">Mọi giờ ở đây là giờ Việt Nam.</p>}

      <h2 className="mt-4 text-lg">Đã chọn {draft.times.length}/{LIMITS.times}</h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {draft.times.map((at) => (
          <li key={at} className="pop">
            <button data-track="plan-bo-gio" className="press flex min-h-11 items-center gap-2 rounded-xl border-2 border-line pr-2.5 pl-3 font-semibold tabular-nums" aria-label={`Bỏ ${vnLabel(at)}`} onClick={() => toggle(at)}>
              {vnLabel(at)}
              <svg viewBox="0 0 24 24" aria-hidden className="size-4 text-soft" stroke="currentColor" strokeWidth="3.500" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </li>
        ))}
      </ul>
      <Bar>
        <p role="alert" className="text-red">{error}</p>
        <button className="btn-main w-full" onClick={() => {
          const issue = textProblem(cleanText(draft.title), "Tên kèo", LIMITS.title);
          if (issue) { title.current?.focus(); return fail(issue); }
          if (!draft.times.length) return fail("Chọn ít nhất một mốc giờ");
          onNext();
        }}>Tiếp</button>
      </Bar>
    </>
  );
}

function Where({ draft, change, name, leave }: StepProps & { name: string; leave: () => Promise<void> }) {
  const [, go] = useLocation();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const first = draft.times[0] ?? 0;
  const leads = closeLeads(first, Date.now());
  const lead = draft.lead !== undefined && leads.includes(draft.lead) ? draft.lead : defaultLead(leads);
  const closeAt = Math.floor((first - lead) / 60_000) * 60_000;
  // Luôn chừa sẵn một ô trống ở cuối, khỏi cần nút thêm
  const rows = draft.places.at(-1)?.trim() && draft.places.length < LIMITS.places ? [...draft.places, ""] : draft.places;

  async function create() {
    const input = { name, title: draft.title, times: draft.times, places: draft.places, closeAt: Math.max(closeAt, Date.now() + 60_000) };
    const parsed = parsePlan(input, Date.now());
    if ("problem" in parsed) { haptic("error"); return setError(parsed.problem.message); }
    setSaving(true);
    setError("");
    try {
      const me = await ensureMe(input.name).then(meKey, () => undefined);
      const { id, token } = await request<{ id: string; token: string }>("POST", "/plans", { data: { ...input, source: draft.source, me } });
      track("plan-co-link");
      if (draft.source) track("plan-lan");
      rememberPlan({ id, token, title: parsed.plan.title, createdAt: Date.now() });
      saveDraft(null);
      if (!alive.current) return;
      haptic("success");
      await leave(); // vuốt về từ trang kèo thì ra màn chọn mẫu, không đi ngược từng bước
      go(`/plan/${id}`);
    } catch (err) {
      haptic("error");
      setError(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <>
      <h1>Rồi đi đâu?</h1>
      <p className="mt-1 text-soft">Ghi mấy chỗ cho tụi nó chọn. Chưa biết thì để trống.</p>
      <div className="mt-4 space-y-2">
        {rows.map((place, i) => (
          <input key={i} className={`${i ? "enter" : ""} field`} value={place} maxLength={LIMITS.place} autoComplete="off" enterKeyHint="done"
            aria-label={`Chỗ ${i + 1}`} placeholder={i ? "Chỗ khác nữa" : TEMPLATES[draft.kind].place}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
            onChange={(e) => { change({ places: rows.map((p, n) => (n === i ? e.target.value : p)) }); setError(""); }} />
        ))}
      </div>

      <h2 className="mt-7 text-lg">App tự chốt lúc {vnLabel(closeAt)}</h2>
      <p className="mt-1 text-soft">Tới lúc đó cái nào đông phiếu nhất thì lấy. Bạn chốt sớm hơn cũng được.</p>
      {leads.length > 1 && (
        <>
        <p id="lead" className="mt-3 font-semibold">Chốt trước mốc sớm nhất</p>
        <div role="group" aria-labelledby="lead" className="mt-2 grid grid-cols-3 gap-2">
          {leads.map((l) => (
            <button data-track="plan-gio-chot" key={l} aria-pressed={l === lead} onClick={() => change({ lead: l })}
              className={`press min-h-12 rounded-xl font-semibold ${l === lead ? "bg-brand text-on-brand" : "bg-tint text-text"}`}>{l === 24 * HOUR ? "1 ngày" : span(l)}</button>
          ))}
        </div>
        </>
      )}
      <Bar>
        <p role="alert" className="text-red">{error}</p>
        <p className="mb-2 text-sm">Ai có link cũng thấy giờ, chỗ hẹn và tên người trả lời. Kèo tự xóa 3 ngày sau giờ hẹn.</p>
        <button data-track="plan-nut-tao" className="btn-main w-full" disabled={saving} onClick={create}>{saving ? "Đang tạo…" : "Tạo link"}</button>
      </Bar>
    </>
  );
}
