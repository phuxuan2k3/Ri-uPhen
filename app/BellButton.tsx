import { useEffect } from "react";
import { Link } from "wouter";
import { FEATURES } from "./features.ts";

/** Chuông trên thanh điều chỉnh: có tin mới thì lắc và hiện số đỏ. */
export function BellButton() {
  const news = FEATURES.reduce((sum, f) => sum + (f.useBadge?.() ?? 0), 0); // danh sách app cố định nên thứ tự hook không đổi
  useEffect(() => { // số đỏ trên icon ở màn hình chính đi theo cái chuông
    (news ? navigator.setAppBadge?.(news) : navigator.clearAppBadge?.())?.catch(() => { /* máy không cho */ });
  }, [news]);
  return (
    <Link href="/notifications" data-track="chuong" aria-label={news ? `Thông báo, ${news} tin mới` : "Thông báo"} className="press relative grid h-11 w-10 place-items-center">
      <svg key={news} viewBox="0 0 24 24" aria-hidden className={`size-6 text-ink ${news ? "ringing" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10M10 20a2.2 2.2 0 0 0 4 0" />
      </svg>
      {news > 0 && <span aria-hidden className="absolute top-0.5 right-0 min-w-5 rounded-full bg-danger px-1 text-center text-xs leading-5 font-semibold text-white">{news > 99 ? "99+" : news}</span>}
    </Link>
  );
}
