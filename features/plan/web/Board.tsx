import { PersonAvatar } from "../../../core/web/Avatar.tsx";
import { useState } from "react";
import { Link } from "wouter";
import { CopyButton } from "../../../core/web/CopyButton.tsx";
import { ANSWER_LABEL, decide, tally, vnTime, type PlanView } from "../shared.ts";
import { copyNote, Leaf, sendLink } from "./parts.tsx";
import type { Screen } from "./Plan.tsx";

/** Đang bầu: phương án nào dẫn, ai đã trả lời. */
export function Board({ plan, onOpen }: { plan: PlanView; onOpen: (screen: Screen) => void }) {
  const [note, setNote] = useState("");
  const link = `${location.origin}/plan/${plan.id}`;
  const lead = decide(plan, plan.votes);
  const mine = plan.votes.find((v) => v.id === plan.me);
  const waiting = plan.owner && plan.votes.length === 1;
  return (
    <>
      {plan.owner && (
        <>
          <div className="mt-4 flex gap-2">
            <button data-track="plan-gui" className="btn-main flex-1" onClick={async () => setNote(await sendLink(link))}>Gửi link</button>
            <CopyButton track="plan-copy" text={link} onDone={(ok) => setNote(copyNote(ok, link))} />
          </div>
          <p role="status" className="mt-2 break-words">{note || (waiting && "Mới có mình bạn. Quăng link vào nhóm chat đi.")}</p>
        </>
      )}
      {mine && (
        <p className="mt-2 flex flex-wrap items-center gap-x-3">
          <span>Bạn chọn <b className="font-semibold">{ANSWER_LABEL[mine.answer]}</b>{mine.reason && `: ${mine.reason}`}.</span>
          <button data-track="plan-sua-phieu" className="link" onClick={() => onOpen("edit")}>Sửa phiếu</button>
        </p>
      )}

      <h2 className="mt-4">Giờ</h2>
      <ul className="mt-2 space-y-2">
        {plan.times.map((at, i) => <Row key={at} plan={plan} kind="times" index={i} leading={!waiting && lead.time === i} waiting={waiting} at={at} title={vnTime(at).clock} />)}
      </ul>
      {plan.places.length > 0 && (
        <>
          <h2 className="mt-6">Chỗ</h2>
          <ul className="mt-2 space-y-2">
            {plan.places.map((place, i) => <Row key={place} plan={plan} kind="places" index={i} leading={!waiting && lead.place === i} waiting={waiting} title={place} />)}
          </ul>
        </>
      )}
      <People plan={plan} />
      {plan.owner
        ? <button data-track="plan-nut-chot" className="btn-line mt-6 w-full" onClick={() => onOpen("pick")}>Chốt luôn</button>
        : <Link data-track="plan-ru-tiep" href={`/plan?from=${plan.id}`} className="btn-line mt-6 w-full">Rủ kèo của bạn</Link>}
    </>
  );
}

function Row({ plan, kind, index, leading, waiting, at, title }: { plan: PlanView; kind: "times" | "places"; index: number; leading: boolean; waiting: boolean; at?: number; title: string }) {
  const { all } = tally(plan.votes, kind, index);
  const names = plan.votes.filter((v) => v.answer !== "no" && v[kind].includes(index)).map((v) => v.name);
  return (
    <li className={`relative flex min-h-14 items-center gap-3 overflow-hidden rounded-xl bg-tint py-2 pr-4 ${at === undefined ? "pl-4" : "pl-2"}`}>
      <span aria-hidden className="fill absolute inset-0 origin-left bg-tint-strong" style={{ transform: `scaleX(${waiting ? 0 : all / plan.votes.length})` }} />
      {at !== undefined && <span className="relative"><Leaf at={at} /></span>}
      <span className="relative min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2">
          <span className={`font-bold break-words ${at === undefined ? "text-lg leading-snug" : "text-2xl tabular-nums"}`}>{title}</span>
          {leading && <span className="rounded-full bg-brand px-2 text-sm font-semibold text-on-brand">Đang dẫn</span>}
        </span>
        <span className="block truncate text-sm">{names.join(", ") || "Chưa ai chọn"}</span>
      </span>
      <span className="relative text-3xl font-bold text-ink tabular-nums" aria-label={`${all} phiếu`}>{all}</span>
    </li>
  );
}

/** Ai trả lời gì. Đã chốt giờ thì tách riêng người muốn đi mà kẹt đúng giờ đó. */
export function People({ plan }: { plan: PlanView }) {
  const time = plan.decided?.time;
  const going = plan.votes.filter((v) => v.answer === "go");
  const groups: [string, PlanView["votes"]][] = [
    [ANSWER_LABEL.go, going.filter((v) => time === undefined || v.times.includes(time))],
    ["Kẹt giờ", going.filter((v) => time !== undefined && !v.times.includes(time))],
    [ANSWER_LABEL.maybe, plan.votes.filter((v) => v.answer === "maybe")],
    [ANSWER_LABEL.no, plan.votes.filter((v) => v.answer === "no")],
  ];
  return (
    <>
      <h2 className="mt-6">Tụi nó nói gì</h2>
      <dl className="sheet mt-2 divide-y divide-line py-1">
        {groups.filter(([, list]) => list.length).map(([label, list]) => (
          <div key={label} className="flex gap-3 py-3">
            <dt className="w-24 shrink-0 font-semibold text-ink">{label} <span className="tabular-nums">{list.length}</span></dt>
            <dd className="min-w-0 flex-1 break-words">
              {list.map((v) => <span key={v.id} className="mr-3 mb-1 inline-flex items-center gap-1.5 align-middle"><PersonAvatar person={v.person} name={v.name} rev={v.avatar} className="size-7 text-xs" />{v.name}{v.reason && <span className="text-soft"> ({v.reason.toLowerCase()})</span>}{v.present === false && <span className="text-red"> (mất tích)</span>}</span>)}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
