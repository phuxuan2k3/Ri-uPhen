import { useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { FEATURES } from "./features.ts";
import { cleanText, NAME_MAX, parseName } from "../core/text.ts";
import { Avatar } from "../core/web/Avatar.tsx";
import type { WebFeature } from "../core/web/feature.ts";
import { haptic } from "../core/web/feel.ts";
import { Shuffle } from "../core/web/icons.tsx";
import { cachedMe, ensureMe, meKey, rememberMe, type Me } from "../core/web/me.ts";
import { PhotoButton } from "../core/web/PhotoButton.tsx";
import { compress } from "../core/web/photo.ts";
import { request } from "../core/web/request.ts";
import { loadName, nextName, saveName } from "../core/web/name.ts";

const [MAIN, ...OTHERS] = FEATURES;
const useNoBadge = () => 0;

/** Màn hình chính: một ô tên và lưới các app. Rieuphen là app đầu tiên. */
export function Home({ off }: { off: string[] }) {
  const closed = (app: WebFeature) => !!app.insight && off.includes(app.insight.id);
  const [, go] = useLocation();
  const search = useSearch();
  const [name, setName] = useState(() => loadName() || nextName());
  const news = (MAIN.useBadge ?? useNoBadge)();
  const [spins, setSpins] = useState(0);
  const [note, setNote] = useState("");
  const field = useRef<HTMLInputElement>(null);

  const [me, setMe] = useState(cachedMe);

  async function pickAvatar(file: File) {
    const parsed = parseName(cleanText(name) || nextName());
    if ("problem" in parsed) return setNote(parsed.problem.message);
    const photo = await compress(file, 256, 40 * 1024);
    const data = await new Promise<string>((done, fail) => {
      const reader = new FileReader();
      reader.onload = () => done((reader.result as string).split(",")[1]!);
      reader.onerror = () => fail(reader.error);
      reader.readAsDataURL(photo);
    });
    saveName(parsed.name);
    await ensureMe(parsed.name);
    const next = await request<Me>("PUT", "/me/avatar", { data: { data }, token: meKey() });
    rememberMe(next);
    setMe(next);
    setNote("");
  }

  function openApp(path = MAIN.path) {
    const parsed = parseName(cleanText(name) || nextName()); // xóa trắng thì tự lấy tên bựa
    if ("problem" in parsed) {
      setNote(parsed.problem.message);
      haptic("error");
      return field.current?.focus();
    }
    saveName(parsed.name);
    if (me && me.name !== parsed.name) ensureMe(parsed.name).catch(() => { /* lần sau cập nhật */ });
    go(`${path}${search ? `?${search}` : ""}`);
  }

  return (
    <div className="flex flex-col items-center text-center">
      {/* Ảnh nằm góc trái, ngang hàng thanh công cụ, để nút mở app vẫn thấy ngay */}
      <PhotoButton label="Đổi ảnh đại diện" className="press relative mt-2 self-start rounded-full" onPick={pickAvatar} onError={setNote}>
        <Avatar person={me?.id} name={name} rev={me?.avatar} className="size-11 text-xl" />
        <span aria-hidden className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full border-2 border-paper bg-brand text-sm leading-none font-bold text-on-brand">+</span>
      </PhotoButton>
      <label htmlFor="name" className="text-soft">Hôm nay bạn là</label>
      <div className="flex w-full flex-col items-center">
        <input id="name" ref={field} key={spins} value={name} maxLength={NAME_MAX} autoComplete="off" autoCapitalize="words" enterKeyHint="done"
          className={`${spins ? "pop" : ""} mt-1 w-full outline-offset-0 border-b-2 border-dotted border-edge bg-transparent py-2 text-center font-bold text-ink`}
          style={{ fontSize: `clamp(16px, calc((min(100vw, 36rem) - 44px) / ${Math.max(name.length, 1) * 0.56}), 32px)` }} // tên dài thì chữ nhỏ lại
          onFocus={(e) => e.target.select()} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          onChange={(e) => { setName(e.target.value); setNote(""); }} />
        <button data-track="ten-khac" data-fast className="press mt-3 flex min-h-11 items-center gap-2 rounded-xl bg-tint px-5 font-semibold text-ink"
          onClick={() => { setName(nextName()); setSpins(spins + 1); setNote(""); }}>
          <span className="spin" style={{ transform: `rotate(${spins * -180}deg)` }}><Shuffle /></span>Tên khác
        </button>
      </div>

      {/* Lưới 4 cột: Rieuphen chiếm 2x2, app khác mỗi app một ô */}
      <div className="mt-5 grid w-full max-w-sm grid-cols-4 items-start gap-x-3 gap-y-4">
        <button data-track="mo-app" className="press col-span-2 row-span-2 flex flex-col items-center" onClick={() => openApp()}>
          <span className="hero relative block aspect-square w-full">
            <span className="app-icon relative size-full p-3" style={{ backgroundColor: "var(--color-icon)" }}><MAIN.Icon /></span>
            <span className="absolute -top-2 -right-2 rounded-full border-2 border-paper bg-danger px-2.5 py-0.5 text-sm font-semibold text-white">{closed(MAIN) ? "Bảo trì" : news > 0 ? <><span aria-hidden>{news > 99 ? "99+" : news}</span><span className="sr-only">{news} tin mới</span></> : "Mới"}</span>
          </span>
          <span className="mt-2 text-lg font-semibold text-ink">{MAIN.name}</span>
        </button>
        {OTHERS.filter((app) => !app.hidden).map((app) => <SmallApp key={app.name} app={app} closed={closed(app)} onOpen={() => openApp(app.path)} />)}
        <span className="flex flex-col items-center">
          <span className="aspect-square w-full max-w-17 rounded-[23%] border-2 border-dashed border-edge" />
          <span className="mt-1 text-sm leading-tight text-soft">Còn nữa</span>
        </span>
      </div>

      <button data-track="mo-app" className="btn-main mt-6 w-full max-w-sm flex-col py-3" onClick={() => openApp()}>
        <span className="text-lg">Mở {MAIN.name}</span>
        <span className="text-sm font-normal">{MAIN.tagline}</span>
      </button>
      <p role="status" className="mt-2 min-h-6 text-red">{note}</p>
    </div>
  );
}

function SmallApp({ app, closed, onOpen }: { app: WebFeature; closed: boolean; onOpen: () => void }) {
  const news = (app.useBadge ?? useNoBadge)() + (app.useCount ?? useNoBadge)();
  return (
    <button data-track="mo-app" className="press flex flex-col items-center" onClick={onOpen}>
      <span className="relative w-full max-w-17">
        <span className={`app-icon aspect-square w-full bg-icon p-1.5 ${closed ? "opacity-40" : ""}`}><app.Icon /></span>
        {!closed && news > 0 && <span className="absolute -top-1.5 -right-1.5 rounded-full bg-danger px-1.5 text-sm font-semibold text-white">{news > 99 ? "99+" : news}</span>}
      </span>
      <span className="mt-1 text-sm leading-tight">{app.name}</span>
      {closed && <span className="text-xs text-red">Bảo trì</span>}
    </button>
  );
}
