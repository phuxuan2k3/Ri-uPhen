import { money } from "../shared.ts";
import { inbox } from "./inbox.ts";

export const useNotices = () => inbox.useNotices((i) => ({ track: "split-tin", href: `/split/${i.group}`, text: `${i.name} báo đã chuyển ${money(i.amount)} (${i.title})` }));
