import { pathOf, type Insight } from "../../../core/insight.ts";
import { ANNOY, ENOUGH, ERROR, ERROR_API_TIP, EXIT, GOALS, ITEM, QUICK, type Rule } from "../content/rules.ts";
import { addDays, appOf, visibleTimes, type Report, type SessionRow, type Tally } from "../shared.ts";

// Từ số tổng theo ngày ra danh sách chỗ đáng sửa. Hàm thuần, chạy trên máy người xem.

export interface Filter { app: string; os: string; place: string }
type Sums = Map<string, [sessions: number, sum: number]>;
const n = (sums: Sums, mark: string) => sums.get(mark)?.[0] ?? 0;
const total = (sums: Sums, mark: string) => sums.get(mark)?.[1] ?? 0;
/** place "web" là trình duyệt thường. */
const fits = ([os, place]: Tally, f: Filter) => (!f.os || f.os === os) && (!f.place || f.place === (place || "web"));

export function addUp(tallies: Tally[], filter: Filter): Sums {
  const sums: Sums = new Map();
  for (const t of tallies) {
    if (!fits(t, filter)) continue;
    const old = sums.get(t[2]);
    sums.set(t[2], [(old?.[0] ?? 0) + t[3], (old?.[1] ?? 0) + t[4]]);
  }
  return sums;
}
/** Gộp length ngày, tính lùi từ back ngày trước. */
export const span = (report: Report, back: number, length: number) =>
  Array.from({ length }, (_, i) => addDays(report.today, -back - i)).flatMap((day) => report.days[day] ?? []);

// ----- Tên để đọc -----

export function screenName(apps: Insight[], code: string): string {
  const [path = "", part] = code.split("#");
  for (const { screens } of apps) {
    if (screens[code]) return screens[code];
    if (part && Number(part) >= 0 && (screens[`${path}#*`] || screens[path])) return `${screens[`${path}#*`] ?? `${screens[path]}, bước`} ${Number(part) + 1}`;
    if (screens[path]) return screens[path];
  }
  return code;
}
const eventName = (apps: Insight[], code: string) => (code === "?" ? "nút không tên" : apps.find((a) => a.events[code])?.events[code] ?? code);
const itemName = (apps: Insight[], code: string) => apps.find((a) => a.items?.[code])?.items?.[code];
const errorName = (code: string) => (code.startsWith("api ") ? (code.startsWith("api 0 ") ? `Mất mạng khi gọi ${code.slice(6)}` : `Máy chủ báo lỗi ${code.slice(4)}`) : `Lỗi ${code.replace("@", " ở ").replace(/:(\d+)$/, ", dòng $1")}`);
const TOUCHED: Record<string, string> = { chu: "chữ", hinh: "hình" };
const touchedName = (what: string) => TOUCHED[what] ?? what;

// ----- Chỗ đáng sửa -----

export interface Issue {
  key: string;
  title: string;
  app: string;
  /** Dấu của phiên bị, để hỏi máy chủ các phiên đó. */
  mark: string;
  base: string;
  hit: number;
  seen: number;
  rate: number;
  /** Tuần trước, null là chưa đủ để so. */
  before: number | null;
  over: number;
  near: number;
  /** Phần rơi thêm so với trung bình. */
  extra: number;
  score: number;
  status: "sua" | "it" | "nhe";
  /** "60 trong 200 phiên tới đây thì thoát". */
  line: string;
  tip: string;
  facts: string[];
  groups: { name: string; hit: number; seen: number }[];
}

export const OS_NAME: Record<string, string> = { android: "Android", iphone: "iPhone", khac: "Máy khác" };
export const PLACE_NAME: Record<string, string> = { web: "trình duyệt", "": "trình duyệt", zalo: "Zalo", facebook: "Facebook", tiktok: "TikTok", khac: "app khác" };
export const percent = (rate: number) => `${rate > 0 && rate < 0.1 ? (rate * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) : Math.round(rate * 100)}%`;
export const count = (value: number) => Math.round(value).toLocaleString("vi-VN");
export const seconds = (ds: number) => (ds < 600 ? `${(ds / 10).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} giây` : `${Math.floor(ds / 600)} phút ${Math.floor((ds % 600) / 10)} giây`);

/** Càng gần lúc chia sẻ thì càng đáng sửa: 1 ở đầu phễu, 2 ở cuối phễu. */
export function nearShare(app: Insight | undefined, code: string): number {
  let best = 1;
  for (const { steps } of app?.funnels ?? []) {
    const has = (exact: boolean) => steps.flatMap(([want], i) =>
      ([want].flat().some((w) => (exact ? w === code : w[0] === "/" && pathOf(w) === pathOf(code))) ? [i / (steps.length - 1)] : []));
    const exact = has(true), places = exact.length ? exact : has(false);
    if (places.length) best = Math.max(best, 1 + places.reduce((a, b) => a + b) / places.length);
  }
  return best;
}
const ruleOf = (rules: Record<string, Rule>, code: string): Rule => rules[code] ?? (/#\d+$/.test(code) ? rules[`${pathOf(code)}#*`] : undefined) ?? rules[""]!;

export function findIssues(report: Report, apps: Insight[], filter: Filter): Issue[] {
  const week = span(report, 0, 7);
  const now = addUp(week, filter), old = addUp(span(report, 7, 7), filter);
  const byApp = (id: string) => apps.find((a) => a.id === id);
  const items = new Set(apps.flatMap((a) => Object.keys(a.items ?? {})));
  const ends = new Set(apps.flatMap((a) => a.ends ?? []));
  const issues: Issue[] = [];

  /** average: mức trung bình của cả nhóm. Trung bình đã xấu hơn ngưỡng thì so với ngưỡng, kẻo chỗ nào cũng tệ lại thành bình thường. */
  function put(x: { mark: string; base: string; title: string; app: string; over: number; average: number; tip: string; at?: string; verb: string; facts?: string[]; people?: number }) {
    const hit = n(now, x.mark), seen = n(now, x.base), people = x.people ?? hit;
    if (!people || !seen || (filter.app && x.app && x.app !== filter.app)) return;
    const rate = hit / seen, seenOld = n(old, x.base);
    const near = x.at ? nearShare(byApp(x.app), x.at) : 1;
    const extra = Math.max(0, rate - Math.min(x.average, x.over));
    const groups = new Map<string, { name: string; hit: number; seen: number }>();
    for (const t of week) {
      if ((t[2] !== x.mark && t[2] !== x.base) || !fits(t, filter)) continue;
      const name = `${OS_NAME[t[0]] ?? t[0]}, ${PLACE_NAME[t[1]] ?? t[1]}`;
      const g = groups.get(name) ?? { name, hit: 0, seen: 0 };
      if (t[2] === x.mark) g.hit += t[3];
      if (t[2] === x.base) g.seen += t[3];
      groups.set(name, g);
    }
    issues.push({
      key: x.mark, title: x.title, app: x.app, mark: x.mark, base: x.base, hit, seen, rate, over: x.over, near, extra, tip: x.tip, facts: x.facts ?? [],
      before: seenOld >= 20 ? n(old, x.mark) / seenOld : null,
      score: people * extra * near,
      status: seen < ENOUGH ? "it" : rate > x.over ? "sua" : "nhe",
      line: `${count(hit)} trong ${count(seen)} ${x.verb}`,
      groups: [...groups.values()].filter((g) => g.seen).sort((a, b) => b.hit - a.hit || b.seen - a.seen),
    });
  }
  const marks = [...now.keys()];
  const starting = (prefix: string) => marks.filter((m) => m.startsWith(prefix)).map((m) => m.slice(prefix.length));
  /** Tỉ lệ chung của một nhóm dấu. */
  const mean = (pairs: [mark: string, base: string][]) => {
    const seen = pairs.reduce((sum, [, b]) => sum + n(now, b), 0);
    return seen ? pairs.reduce((sum, [m]) => sum + n(now, m), 0) / seen : 0;
  };
  const stay = (s: string) => seconds(total(now, `s:${s}`) / n(now, `s:${s}`));

  // Vào rồi thoát ngay
  const entries = starting("in:");
  const quickMean = mean(entries.map((e) => [`quick:${e}`, `in:${e}`]));
  for (const e of entries) {
    const ms = total(now, `load:${e}`) / (n(now, `load:${e}`) || 1);
    put({ mark: `quick:${e}`, base: `in:${e}`, title: `Vào "${apps.find((a) => a.entries?.[e])?.entries?.[e] ?? screenName(apps, e)}" rồi thoát ngay`, app: appOf(apps, e), over: QUICK.over, average: quickMean, at: e,
      verb: "phiên vào từ đây thoát trong 10 giây, không chạm gì", tip: ms > QUICK.slowMs ? QUICK.tipSlow : QUICK.tip,
      facts: ms ? [`Hiện trang trung bình ${seconds(ms / 100)}`] : [] });
  }

  // Thoát ở từng màn
  const screens = starting("s:").filter((s) => !items.has(s) && !ends.has(s));
  const exitMean = mean(screens.map((s) => [`x:${s}`, `s:${s}`]));
  for (const s of screens) {
    const rule = ruleOf(EXIT, s);
    put({ mark: `x:${s}`, base: `s:${s}`, title: `Thoát ở "${screenName(apps, s)}"`, app: appOf(apps, s), over: rule.over, average: exitMean, at: s, tip: rule.tip,
      verb: "phiên tới đây thì thoát", facts: [`Ở lại màn này trung bình ${stay(s)}`] });
  }

  // Câu mẫu làm nản
  const shown = starting("s:").filter((s) => items.has(s));
  const itemMean = mean(shown.map((s) => [`x:${s}`, `s:${s}`]));
  for (const s of shown) {
    const app = apps.find((a) => a.items?.[s])!;
    put({ mark: `x:${s}`, base: `s:${s}`, title: `Câu mẫu: ${app.items![s]}`, app: app.id, over: itemMean * ITEM.times, average: itemMean, tip: ITEM.tip,
      verb: "phiên gặp câu này thì thoát", facts: [`Dừng ở câu này trung bình ${stay(s)}`, `Câu mẫu nói chung bị thoát ${percent(itemMean)}`] });
  }

  // Mục tiêu của từng app
  for (const app of apps) for (const goal of app.goals ?? []) {
    const rule = GOALS[goal.id] ?? GOALS[""]!;
    put({ mark: `gx:${goal.id}`, base: `g:${goal.id}`, title: goal.name, app: app.id, over: rule.over, average: rule.over, at: goal.from, tip: rule.tip, verb: "phiên" });
  }

  // Chỗ gây bực
  for (const [kind, name] of [["r", "Chạm dồn"], ["m", "Chạm hụt"], ["k", "Kéo thẻ bị bật lại"], ["qb", "Vừa vào đã lùi"]] as const) {
    const found = starting(`${kind}:`).map((rest) => ({ rest, screen: rest.split("|")[0]!, what: rest.split("|")[1] }));
    const average = mean(found.map(({ rest, screen }) => [`${kind}:${rest}`, `s:${screen}`]));
    for (const { rest, screen, what } of found) {
      const on = what === undefined ? "" : kind === "m" ? ` vào ${touchedName(what)}` : ` vào "${eventName(apps, what)}"`;
      put({ mark: `${kind}:${rest}`, base: `s:${screen}`, title: `${name}${on} ở "${screenName(apps, screen)}"`, app: appOf(apps, screen), over: ANNOY[kind].over, average, at: screen,
        tip: ANNOY[kind].tip, verb: "phiên vào màn này bị" });
    }
  }

  // Lỗi có đuổi khách không
  for (const e of starting("e:")) {
    const met = n(now, `e:${e}`), at = e.startsWith("api ") ? e.split(" ")[3] : undefined;
    put({ mark: `eo:${e}`, base: `e:${e}`, title: errorName(e), app: at ? apps.find((a) => a.api?.includes(at))?.id ?? "" : "", over: Math.min(1, exitMean * ERROR.times), average: exitMean,
      tip: at ? ERROR_API_TIP : ERROR.tip, verb: "phiên gặp lỗi thoát trong 30 giây", people: met, facts: [`Mức thoát trung bình ở một màn là ${percent(exitMean)}`] });
  }
  return issues.sort((a, b) => b.score - a.score || b.hit - a.hit || a.key.localeCompare(b.key));
}

// ----- Hôm nay, phễu, quay lại, biểu đồ -----

export interface Today { opens: number; makers: number; viral: number | null; quick: number | null }
export function todayOf(tallies: Tally[], apps: Insight[], filter: Filter): Today {
  const sums = addUp(tallies, filter);
  const viral = (filter.app ? apps.find((a) => a.id === filter.app) : apps.find((a) => a.viral))?.viral;
  const entries = [...sums.keys()].filter((m) => m.startsWith("in:") && (!filter.app || appOf(apps, m.slice(3)) === filter.app)).map((m) => m.slice(3));
  const seen = entries.reduce((sum, e) => sum + n(sums, `in:${e}`), 0);
  const made = viral ? total(sums, `v:${viral.made}`) : 0;
  return {
    opens: n(sums, filter.app ? `a:${filter.app}` : "all"),
    makers: viral ? n(sums, `v:${viral.made}`) : 0,
    viral: viral && made ? total(sums, `v:${viral.spread}`) / made : null,
    quick: seen ? entries.reduce((sum, e) => sum + n(sums, `quick:${e}`), 0) / seen : null,
  };
}

export function funnelsOf(report: Report, apps: Insight[], filter: Filter) {
  const sums = addUp(span(report, 0, 7), filter);
  return apps.filter((a) => !filter.app || a.id === filter.app).flatMap((a) => (a.funnels ?? []).map((f) => ({
    id: f.id, name: f.name, app: a.name, steps: f.steps.map(([, name], i) => ({ name, sessions: n(sums, `f:${f.id}:${i}`) })),
  })));
}

/** Theo app dùng lần đầu: bao nhiêu máy quay lại trong ngày 1 tới 6, và ngày 7 tới 13. */
export function returnsOf(report: Report, apps: Insight[], filter: Filter) {
  const all = addUp(span(report, 0, 28), filter), older = addUp(span(report, 1, 27), filter), oldest = addUp(span(report, 7, 21), filter);
  return apps.slice(1).filter((a) => !filter.app || a.id === filter.app).map((a) => ({
    name: a.name,
    after1: { hit: n(all, `back1:${a.id}`), seen: n(older, `new:${a.id}`) },
    after7: { hit: n(all, `back7:${a.id}`), seen: n(oldest, `new:${a.id}`) },
  }));
}

/** Một điểm mỗi ngày trong 28 ngày. */
export const daily = <T>(report: Report, value: (tallies: Tally[]) => T) =>
  Array.from({ length: 28 }, (_, i) => addDays(report.today, i - 27)).map((day) => ({ day, value: value(report.days[day] ?? []) }));
export const rateOf = (tallies: Tally[], filter: Filter, mark: string, base: string) => {
  const sums = addUp(tallies, filter), seen = n(sums, base);
  return seen ? n(sums, mark) / seen : null;
};

// ----- Xem lại một phiên -----

interface Stop { screen: string; stay: number; did: { text: string; bad: boolean }[] }

/** Chuỗi bước thô thành từng màn: ở bao lâu, làm gì. */
export function stopsOf(row: Pick<SessionRow, "steps" | "info">, apps: Insight[]): Stop[] {
  const { at, end } = visibleTimes(row.steps, row.info.age);
  const stops: (Stop & { since: number })[] = [];
  row.steps.forEach(([, code], i) => {
    const rest = code.slice(2), t = at[i]!;
    if (code[0] === ">") {
      const last = stops.at(-1);
      if (last) last.stay = t - last.since;
      stops.push({ screen: screenName(apps, code.slice(1)), since: t, stay: 0, did: [] });
      return;
    }
    const act = (text: string, bad = false) => stops.at(-1)?.did.push({ text, bad });
    if (code[0] === "t") act(`bấm ${rest === "?" ? "nút không tên" : `"${eventName(apps, rest)}"`}`);
    else if (code[0] === "v") act(eventName(apps, rest).toLowerCase());
    else if (code[0] === "i") act(`câu mẫu "${itemName(apps, rest) ?? rest}"`);
    else if (code[0] === "r") act(`chạm dồn vào ${eventName(apps, rest)}`, true);
    else if (code[0] === "m") act(`chạm hụt vào ${touchedName(rest)}`, true);
    else if (code[0] === "e") act(errorName(rest).toLowerCase(), true);
    else if (code[0] === "a") act(errorName(`api ${rest}`).toLowerCase(), true);
    else if (code[0] === "d") act(rest === "next" ? "kéo sang câu sau" : "kéo về câu trước");
    else if (code === "k") act("kéo thẻ bị bật lại", true);
    else if (code === "g") act("có gõ chữ");
    else if (code === "b") act("lùi lại");
    else if (code === "h" && i < row.steps.length - 1) act("chuyển sang chỗ khác rồi quay lại");
  });
  const last = stops.at(-1);
  if (last) last.stay = end - last.since;
  return stops;
}
