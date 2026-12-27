import { createInbox } from "../../../core/web/inbox.ts";
import { request } from "../../../core/web/request.ts";
import type { Ticket } from "../shared.ts";
import { myReports } from "./store.ts";

export async function fetchTickets(): Promise<{ items: Ticket[]; now: number }> {
  const ids = myReports();
  return ids.length ? request("POST", "/bug/mine", { data: { ids } }) : { items: [], now: 0 };
}

/** Tin cho chuông: chỉ những yêu cầu đã đổi trạng thái. */
export const progress = createInbox<Ticket>("bug:seen", async () => {
  if (!myReports().length) return null;
  const { items, now } = await fetchTickets();
  return { items: items.filter((t) => t.at > 0), now };
});
