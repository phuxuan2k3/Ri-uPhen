import { createInbox } from "../../../core/web/inbox.ts";
import { cachedMe, meKey } from "../../../core/web/me.ts";
import { request } from "../../../core/web/request.ts";
import type { DmNews } from "../shared.ts";

/** Ai vừa nhắn riêng cho mình. Máy chưa có hồ sơ thì chưa ai nhắn được, khỏi hỏi. */
export const inbox = createInbox<DmNews>("dm:seen", async () =>
  cachedMe() ? request("POST", "/dm/inbox", { data: {}, token: meKey() }) : null);
