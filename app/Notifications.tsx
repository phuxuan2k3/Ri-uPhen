import { Link } from "wouter";
import { PushToggle } from "../core/web/PushToggle.tsx";
import { FEATURES } from "./features.ts";

/** Trang thông báo chung: nút báo về máy, rồi tới tin của từng app. */
export function Notifications() {
  return (
    <>
      <h1>Thông báo</h1>
      <PushToggle label="Báo về máy cả khi tắt app" iphone="Muốn iPhone báo cả khi tắt app: bấm Chia sẻ, chọn Thêm vào MH chính, rồi mở RiêuPhen từ đó." />
      {/* Chỗ trống chỉ hiện khi không app nào có tin */}
      <div className="peer">{FEATURES.map(({ name, Notices }) => Notices && <Notices key={name} />)}</div>
      <div className="hidden peer-empty:block">
        <p className="mt-3 text-lg">Chưa có gì hết. Rủ tụi nó vào, có biến là chuông reo.</p>
        <Link href="/" className="btn-main mt-4">Về màn hình chính</Link>
      </div>
    </>
  );
}
