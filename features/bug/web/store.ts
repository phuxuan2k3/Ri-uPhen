import { load, save } from "../../../core/web/storage.ts";
import { LIMITS } from "../shared.ts";
import { gather } from "./gather.ts";

/** Mã các yêu cầu máy này đã gửi, mới nhất trước. */
export const myReports = () => load<string[]>("bug:mine", []);
export const rememberReport = (id: string) => save("bug:mine", [id, ...myReports()].slice(0, LIMITS.mine));

// Chụp lại lúc bấm nút, trước khi sang trang báo lỗi, để biết người ta đang ở màn nào
let taken: ReturnType<typeof gather> | null = null;
export const snapshot = () => { taken = gather(); };
export const detailNow = () => taken ?? gather();
