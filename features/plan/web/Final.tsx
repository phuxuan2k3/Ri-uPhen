import { useEffect, useState } from "react";
import { Link } from "wouter";
import { haptic } from "../../../core/web/feel.ts";
import { inAppBrowser, shareImage } from "../../../core/web/share.ts";
import { useNoel } from "../../../core/web/theme.ts";
import { isComing, span, vnTime, type PlanView, type Vote } from "../shared.ts";
import { People } from "./Board.tsx";
import { calendarFile } from "./ics.ts";
import { Leaf, sendLink } from "./parts.tsx";
import type { Screen } from "./Plan.tsx";
import { drawTicket, TICKET } from "./ticket.ts";

/** Kèo đã chốt: giờ, chỗ, ai đi. Qua giờ hẹn thì điểm danh và phát phiếu. */
export function Final({ plan, decided, onOpen }: { plan: PlanView; decided: NonNullable<PlanView["decided"]>; onOpen: (screen: Screen) => void }) {
  const [note, setNote] = useState("");
  const at = plan.times[decided.time]!;
  const place = decided.place === null ? null : plan.places[decided.place]!;
  const past = plan.now >= at;
  const coming = plan.votes.filter((v) => isComing(v, decided.time));
  const called = coming.some((v) => v.present !== null);
  const gone = coming.filter((v) => v.present === false).sort((a, b) => Number(b.id === plan.me) - Number(a.id === plan.me)); // phiếu của mình lên trước

  function addToCalendar() {
    if (inAppBrowser()) return setNote("Trình duyệt trong app này không mở được lịch. Bạn mở link bằng Safari hoặc Chrome nhé.");
    const url = URL.createObjectURL(new Blob([calendarFile({ id: plan.id, title: plan.title, place, at, now: Date.now() })], { type: "text/calendar;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: "keo.ics" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setNote("Mở file vừa tải là lịch hiện ra.");
  }

  return (
    <>
      <div className="card relative mt-4 p-4">
        <div className="flex items-center gap-4">
          <Leaf at={at} big />
          <div className="min-w-0 flex-1">
            <p className="stamp inline-block -rotate-6 rounded-lg border-4 border-red px-2.5 pt-1 font-[Itim] text-2xl leading-tight whitespace-nowrap text-red">ĐÃ CHỐT</p>
            <p className="mt-2 text-[clamp(2.25rem,12vw,3rem)] leading-none font-bold text-ink tabular-nums">{vnTime(at).clock}</p>
          </div>
        </div>
        <p className="mt-4 text-xl font-bold break-words text-ink">{place ?? "Chưa có chỗ, tự bàn nhé"}</p>
        <p className="mt-1">
          {past ? "Tới giờ rồi. " : `Còn ${span(at - plan.now)} nữa. `}
          {decided.auto ? "App tự chốt theo số đông." : `${plan.host} chốt.`}
        </p>
        {!past && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button data-track="plan-lich" className="btn-main grow" onClick={addToCalendar}>Thêm vào lịch</button>
            {place && <a data-track="plan-ban-do" className="btn-line grow" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`}>Mở bản đồ</a>}
          </div>
        )}
        {past && plan.owner && !called && coming.length > 0 && <button data-track="plan-nut-diem-danh" className="btn-main mt-4 w-full" onClick={() => onOpen("roll")}>Điểm danh</button>}
      </div>
      <p role="status" className="mt-2 break-words">{note}</p>
      {plan.owner && (
        <div className="flex flex-wrap gap-x-5">
          {plan.times.some((t) => t > plan.now) && <button data-track="plan-doi" className="link" onClick={() => onOpen("pick")}>Đổi giờ, chỗ</button>}
          {!past && <button data-track="plan-gui" className="link" onClick={async () => setNote(await sendLink(`${location.origin}/plan/${plan.id}`))}>Gửi link</button>}
          {called && <button data-track="plan-nut-diem-danh" className="link" onClick={() => onOpen("roll")}>Điểm danh lại</button>}
        </div>
      )}

      {gone.length > 0 && <Tickets gone={gone} title={plan.title} me={plan.me} />}
      {called && !gone.length && <p className="sheet mt-4 text-lg font-semibold text-green">Đủ mặt hết, không đứa nào xù. Uy tín.</p>}
      <People plan={plan} />
      {!plan.owner && <Link data-track="plan-ru-tiep" href={`/plan?from=${plan.id}`} className="btn-line mt-6 w-full">Rủ kèo của bạn</Link>}
    </>
  );
}

function Tickets({ gone, title, me }: { gone: Vote[]; title: string; me: number | null }) {
  const [picked, setPicked] = useState(gone[0]!.id);
  const [drawn, setDrawn] = useState<{ player: string; url: string; file: File } | null>(null);
  const [note, setNote] = useState("");
  const noel = useNoel();
  const player = (gone.find((v) => v.id === picked) ?? gone[0]!).name;
  const image = drawn?.player === player ? drawn : null; // đổi người thì bỏ phiếu cũ ngay, kẻo gửi nhầm

  useEffect(() => {
    let url = "", active = true;
    drawTicket({ player, title }).then((blob) => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setDrawn({ player, url, file: new File([blob], "phieu-trum-xu-keo.png", { type: "image/png" }) });
    }, () => active && setNote("Máy không vẽ được phiếu, bạn chụp màn hình nhé."));
    return () => { active = false; URL.revokeObjectURL(url); };
  }, [player, title, noel]);

  return (
    <section className="mt-6">
      <h2>{gone.some((v) => v.id === me) ? "Phiếu của bạn đây" : "Trùm xù kèo"}</h2>
      {gone.length > 1 && (
        <div role="group" aria-label="Chọn người nhận phiếu" className="mt-2 flex flex-wrap gap-2">
          {gone.map((v) => (
            <button key={v.id} aria-pressed={v.name === player} onClick={() => setPicked(v.id)}
              className={`press min-h-11 max-w-full rounded-xl px-3 font-semibold break-words ${v.name === player ? "bg-brand text-on-brand" : "bg-tint text-text"}`}>{v.name}</button>
          ))}
        </div>
      )}
      <div style={{ aspectRatio: `${TICKET.width}/${TICKET.height}` }} className="mx-auto mt-3 max-w-sm">
        {image && <img key={image.url} src={image.url} alt={`Phiếu Trùm xù kèo của ${player}`} className="stamp w-full" />}
      </div>
      <button data-track="plan-chia-phieu" className="btn-main mt-3 w-full" disabled={!image} onClick={async () => { if (image) { haptic("success"); setNote(await shareImage(image, `${player} vừa nhận phiếu Trùm xù kèo.`)); } }}>Chia sẻ phiếu</button>
      <p role="status" className="mt-2">{note}</p>
    </section>
  );
}
