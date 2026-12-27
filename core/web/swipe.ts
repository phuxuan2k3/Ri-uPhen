import { haptic } from "./feel.ts";
import { canGoBack } from "./screens.ts";
import { trackCard } from "./track.ts";

const NOTCH = 24; // cỡ một nấc rung khi kéo thẻ
const FAR = 0.25; // kéo quá phần này của bề ngang thì qua
const EDGE = 24; // sát mép để cho cử chỉ có sẵn của iPhone và Android, khỏi lùi hai lần
const RIM = 44; // thẻ data-card="own": bắt đầu từ dải này vẫn tính là vuốt về, không phải kéo thẻ

/** Thẻ bài đang mở quyết định kéo tới đâu: gán go nếu đi được, để trống thì thẻ bật về. */
export interface CardMove { dir: "next" | "previous"; go?: () => void }

/**
 * Vuốt từ trái sang phải ở bất kỳ đâu để về màn trước, trang chạy theo ngón tay.
 * Nếu màn có thẻ bài ([data-card]) thì thẻ chạy thay cho trang và kéo được cả hai chiều.
 * Thẻ data-card="own" chỉ chạy khi kéo ngay trên nó; vuốt ở ngoài thẻ là về màn trước.
 */
export function enableSwipeBack() {
  let start: { x: number; y: number; at: number; on: Node } | null = null;
  let moving: HTMLElement | null = null; // khác null là đang vuốt
  let isCard = false;
  let ready = false; // thẻ đã kéo đủ xa, thả ra là qua câu
  let notch = 0; // kéo được thêm một nấc thì tích một cái
  let dx = 0, lastX = 0, lastAt = 0, speed = 0;

  const place = (el: HTMLElement, x: number, animate: boolean) => {
    el.style.animation = "none";
    el.style.transition = animate ? "transform 0.18s ease-out, opacity 0.18s" : "none";
    el.style.transform = x ? `translateX(${x}px)${isCard ? ` rotate(${x / 24}deg)` : ""}` : "";
    if (!isCard) el.style.opacity = x ? String(Math.max(0, 1 - x / innerWidth)) : "";
  };
  const card = () => document.querySelector<HTMLElement>("[data-card]");

  addEventListener("touchstart", (e) => {
    const t = e.touches[0]!;
    // Màn khóa trang (chat, DM) thì iPhone không tự vuốt về từ mép được, app nhận luôn
    const left = "locked" in document.documentElement.dataset ? -1 : EDGE;
    start = e.touches.length === 1 && t.clientX > left && t.clientX < innerWidth - EDGE && (canGoBack() || card())
      ? { x: t.clientX, y: t.clientY, at: e.timeStamp, on: e.target as Node } : null;
  }, { passive: true });

  addEventListener("touchmove", (e) => {
    if (!start) return;
    const t = e.touches[0]!;
    dx = t.clientX - start.x;
    if (!moving) {
      const dy = Math.abs(t.clientY - start.y);
      if (Math.max(Math.abs(dx), dy) < 10) {
        // Giữ cử chỉ ngang ngay từ đầu, không thì iPhone giành lấy để cuộn khung tin nhắn
        if (dx > dy && e.cancelable) e.preventDefault();
        return;
      }
      let found = card();
      if (found?.dataset.card === "own" && (start.x <= RIM || !found.contains(start.on))) found = null;
      // Cuộn dọc (ngón cái vuốt hơi xéo vẫn tính là ngang), vuốt ngược khi không có thẻ, hoặc nhấn giữ để bôi chữ thì bỏ qua
      if (e.touches.length > 1 || Math.abs(dx) < dy * 1.2 || (dx < 0 && !found) || e.timeStamp - start.at > 400) { start = null; return; }
      isCard = !!found;
      ready = false;
      notch = 0;
      moving = found ?? document.querySelector("main");
      lastX = start.x; lastAt = start.at; speed = 0;
    }
    if (e.cancelable) e.preventDefault();
    const past = Math.abs(dx) >= innerWidth * FAR;
    if (isCard) {
      const step = Math.trunc(dx / NOTCH);
      if (past && !ready) haptic("strong"); // tay biết lúc nào thả là qua câu
      else if (step !== notch) haptic();
      ready = past;
      notch = step;
    }
    const now = (t.clientX - lastX) / Math.max(1, e.timeStamp - lastAt);
    speed = speed ? (speed + now) / 2 : now; // hất nhanh mà nhịp cuối khựng lại vẫn tính là hất
    lastX = t.clientX; lastAt = e.timeStamp;
    if (moving) place(moving, isCard ? dx : Math.max(0, dx), false);
  }, { passive: false });

  const end = (cancelled: boolean) => {
    start = null;
    const el = moving;
    moving = null;
    if (!el) return;
    const side = Math.sign(dx), far = Math.abs(dx);
    let go: (() => void) | undefined;
    if (!cancelled && far >= 30 && (far >= innerWidth * FAR || speed * side >= 0.4)) {
      const move: CardMove = { dir: side < 0 ? "next" : "previous" };
      if (isCard) dispatchEvent(new CustomEvent("cardmove", { detail: move }));
      go = move.go ?? (side > 0 && canGoBack() ? () => history.back() : undefined);
    }
    if (isCard && !cancelled && far >= 30) trackCard(go ? (side < 0 ? "next" : "previous") : "hut");
    if (!go) return place(el, 0, true);
    if (!isCard || !ready || !("vibrate" in navigator)) haptic(); // Android kéo đủ xa thì đã rung rồi. iPhone có thể chặn rung lúc đang kéo nên rung lại lúc thả
    (document.activeElement as HTMLElement | null)?.blur(); // cất bàn phím
    place(el, side * innerWidth * (isCard ? 1.2 : 1), true);
    // Đang cuộn xuống thì cuộn êm lên đầu trong lúc thẻ bay ra, để thẻ mới không hiện lưng chừng rồi giật lên
    const scrolled = isCard && window.scrollY > 0;
    if (scrolled) window.scrollTo({ top: 0, behavior: "smooth" });
    const reset = () => { el.style.transition = "none"; el.style.transform = el.style.opacity = ""; };
    setTimeout(() => {
      addEventListener("popstate", reset, { once: true });
      setTimeout(() => { removeEventListener("popstate", reset); reset(); }, 400); // thẻ cuối, hoặc trình duyệt không lùi được
      go();
    }, scrolled ? 350 : 130);
  };
  addEventListener("popstate", () => { start = moving = null; }); // trình duyệt đã tự lùi thì thôi, khỏi lùi hai lần
  addEventListener("touchend", () => end(false));
  addEventListener("touchcancel", () => end(true));
}
