import { createInbox } from "../../../core/web/inbox.ts";
import { request } from "../../../core/web/request.ts";
import type { AnswerNews } from "../shared.ts";
import { askedBoxes, senderKey } from "./store.ts";

/** Câu mình hỏi người khác vừa được trả lời. */
export const answers = createInbox<AnswerNews>("ask:answers-seen", async () => {
  const boxes = askedBoxes();
  if (!boxes.length) return null;
  return request("POST", "/ask/answers", { data: { boxes }, token: senderKey() });
});
