import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { haptic } from "./feel.ts";

const HOLD = 300; // giữ lâu hơn chừng này (mili giây) là đang xem, không phải chọn

/**
 * Danh sách phồng theo ngón tay: giữ và rê tới đâu mục đó phồng lên và rung, thả ra thì thôi, không mở gì.
 * Chạm nhanh mới chọn. Chuột và bàn phím dùng như nút bình thường.
 */
export function SlideList<T extends string>(props: { items: readonly T[]; onPick: (item: T) => void; children: (item: T) => ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(-1);
  const current = useRef(-1);
  const picked = useRef(false);
  const press = useRef({ x: 0, y: 0, at: 0, moved: false });
  const [fits, setFits] = useState(false);

  // Chỉ giữ ngón tay cho việc rê khi cả danh sách nằm gọn trong màn hình; không thì phải chừa cho cuộn trang.
  useLayoutEffect(() => {
    const measure = () => {
      const el = list.current!;
      let top = 0;
      for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop;
      setFits(top + el.offsetHeight <= innerHeight);
    };
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, []);

  // Ngón tay chuyển sang vuốt về: thả mục đang phồng và không mở gì
  useEffect(() => {
    const cancel = () => { picked.current = true; current.current = -1; setActive(-1); };
    addEventListener("swipeback", cancel);
    return () => removeEventListener("swipeback", cancel);
  }, []);

  function focus(index: number, buzz: boolean) {
    if (index === current.current) return;
    current.current = index;
    setActive(index);
    if (buzz && index >= 0) haptic();
  }
  /** Tính theo vị trí gốc, không theo vị trí đang phồng, để mục không nhấp nháy khi đứng ở ranh giới. */
  function indexAt(e: PointerEvent) {
    const box = list.current!.getBoundingClientRect();
    const y = e.clientY - box.top;
    if (e.clientX < box.left - 16 || e.clientX > box.right + 16) return -1;
    return ([...list.current!.children] as HTMLElement[]).findIndex((el) => y >= el.offsetTop - 6 && y <= el.offsetTop + el.offsetHeight + 6);
  }
  function pick(index: number) {
    if (index < 0 || picked.current) return;
    picked.current = true;
    // Chờ một nhịp cho thấy mục vừa chọn, và để cú chạm này không rơi trúng nút của màn kế tiếp
    setTimeout(() => props.onPick(props.items[index]!), 140);
  }

  return (
    <div ref={list} className="relative space-y-3 select-none" style={{ touchAction: fits ? "none" : "pan-y" }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => { picked.current = false; press.current = { x: e.clientX, y: e.clientY, at: e.timeStamp, moved: false }; focus(indexAt(e), e.pointerType !== "mouse"); }}
      onPointerMove={(e) => { if (Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 10) press.current.moved = true; if (!picked.current) focus(indexAt(e), e.pointerType !== "mouse"); }}
      onPointerUp={(e) => {
        if (e.pointerType === "mouse") return;
        if (!press.current.moved && e.timeStamp - press.current.at < HOLD) return pick(indexAt(e));
        picked.current = true; // giữ hoặc rê: bỏ qua cú click trình duyệt bắn theo
        focus(-1, false);
      }}
      onPointerCancel={() => focus(-1, false)}
      onPointerLeave={() => { if (!picked.current) focus(-1, false); }}>
      {props.items.map((item, i) => (
        <button key={item} onClick={(e) => { if (e.detail === 0) picked.current = false; pick(i); }} className="slide-item block w-full text-left"
          data-pos={active < 0 ? undefined : i === active ? "active" : i < active ? "above" : "below"}>
          {props.children(item)}
        </button>
      ))}
    </div>
  );
}
