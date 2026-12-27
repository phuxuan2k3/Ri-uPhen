import { createInbox } from "../../../core/web/inbox.ts";
import { request } from "../../../core/web/request.ts";
import type { PaidNews } from "../shared.ts";
import { knownGroups } from "./store.ts";

/** Ai vừa báo đã chuyển tiền trong nhóm mình tạo. */
export const inbox = createInbox<PaidNews>("split:seen", async () => {
  const mine = knownGroups().filter((g) => g.token).slice(0, 20);
  if (!mine.length) return null;
  return request("POST", "/split/inbox", { data: { groups: mine.map(({ id, token }) => ({ id, token })) } });
});
