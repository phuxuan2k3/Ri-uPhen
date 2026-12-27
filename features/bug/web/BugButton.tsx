import { Link } from "wouter";
import { Headset } from "./Headset.tsx";
import { snapshot } from "./store.ts";

/** Người đeo tai nghe trên thanh điều chỉnh: mở trang yêu cầu đã gửi. */
export function BugButton() {
  return (
    <Link href="/bug" aria-label="Báo lỗi" data-track="bao-loi" className="press grid h-11 w-10 place-items-center" onClick={() => { if (location.pathname !== "/bug") snapshot(); }}>
      <Headset className="size-6 text-ink" />
    </Link>
  );
}
