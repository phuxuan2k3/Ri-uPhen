import { useState } from "react";
import { Link, useLocation } from "wouter";
import { haptic } from "../../../core/web/feel.ts";
import { Shuffle } from "../../../core/web/icons.tsx";
import { messageOf, request } from "../../../core/web/request.ts";
import { track } from "../../../core/web/track.ts";
import { ROOM_NAMES } from "../content/rooms.ts";
import { chatProblem, LIMITS, tidy } from "../shared.ts";
import { saveOwned } from "./store.ts";

/** Mở phòng riêng: chỉ một ô tên phòng, có sẵn tên bựa. */
export function NewRoom() {
  const [, go] = useLocation();
  const [at, setAt] = useState(() => Math.floor(Math.random() * ROOM_NAMES.length));
  const [name, setName] = useState(ROOM_NAMES[at]!);
  const [spins, setSpins] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form className="h-full overflow-y-auto px-1 pt-2 pb-6" onSubmit={async (e) => {
      e.preventDefault();
      const clean = tidy(name) || ROOM_NAMES[at]!;
      const problem = chatProblem(clean, "Tên phòng", LIMITS.roomName);
      if (problem) { haptic("error"); return setError(problem); }
      setBusy(true);
      try {
        const { id, token } = await request<{ id: string; token: string }>("POST", "/chat/rooms", { data: { name: clean } });
        track("chat-co-phong");
        saveOwned(id, token);
        haptic("success");
        go(`/chat/${id}`, { replace: true }); // vuốt về là ra phòng chung, không quay lại ô đặt tên
      } catch (err) {
        setError(messageOf(err));
        setBusy(false);
      }
    }}>
      <h1>Mở phòng riêng</h1>
      <p className="mt-1">Có link mới vô được, tối đa {LIMITS.privateSeats} người. Bạn là chủ phòng.</p>
      <label htmlFor="room-name" className="mt-5 block text-soft">Phòng tên gì</label>
      <div className="mt-1 flex gap-2">
        <input id="room-name" key={spins} className={`field min-h-12 min-w-0 flex-1 font-semibold ${spins ? "pop" : ""}`} value={name} maxLength={LIMITS.roomName} autoComplete="off" enterKeyHint="go"
          onChange={(e) => { setName(e.target.value); setError(""); }} />
        <button data-track="chat-ten-phong" type="button" aria-label="Tên phòng khác" className="press grid size-12 shrink-0 place-items-center rounded-xl bg-tint text-ink" onClick={() => {
          const next = (at + 1) % ROOM_NAMES.length;
          setAt(next); setName(ROOM_NAMES[next]!); setSpins(spins + 1); setError("");
        }}><span className="spin" style={{ transform: `rotate(${spins * -180}deg)` }}><Shuffle /></span></button>
      </div>
      <p role="alert" className="min-h-6 text-red">{error}</p>
      <button data-track="chat-mo-phong" className="btn-main mt-2 w-full" disabled={busy}>{busy ? "Đang trải chiếu..." : "Mở phòng"}</button>
      <p className="mt-4 text-sm text-soft">Tin tự xóa sau 24 giờ. Phòng vắng 24 giờ thì xóa luôn.</p>
      <Link href="/privacy" className="link text-sm">Dữ liệu và quyền riêng tư</Link>
    </form>
  );
}
