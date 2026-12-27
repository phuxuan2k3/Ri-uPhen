import { inbox } from "./inbox.ts";

export const useNotices = () => inbox.useNotices((i) => ({ track: "dm-tin", href: `/dm/${i.from}`, text: i.kind === "request" ? `${i.name} muốn DM bạn${i.text && `: ${i.text}`}` : i.kind === "accepted" ? `${i.name} đã nhận DM của bạn` : `${i.name} DM: ${i.text}` }));
