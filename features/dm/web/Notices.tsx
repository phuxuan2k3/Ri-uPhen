import { inbox } from "./inbox.ts";

export const useNotices = () => inbox.useNotices((i) => ({ track: "dm-tin", href: `/dm/${i.from}`, text: i.kind === "request" ? `${i.name} muốn nhắn riêng với bạn` : i.kind === "accepted" ? `${i.name} đã đồng ý nhắn riêng` : `${i.name} nhắn riêng: ${i.text}` }));
