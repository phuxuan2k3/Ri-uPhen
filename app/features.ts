import type { WebFeature } from "../core/web/feature.ts";
import { bug } from "../features/bug/web/index.tsx";
import { ask } from "../features/ask/web/index.tsx";
import { dm } from "../features/dm/web/index.tsx";
import { chat } from "../features/chat/web/index.tsx";
import { plan } from "../features/plan/web/index.tsx";
import { quiz } from "../features/quiz/web/index.tsx";
import { split } from "../features/split/web/index.tsx";

/** Thêm app mới: một dòng import, một chỗ trong danh sách. App đầu tiên được hiện to nhất. */
export const FEATURES: [WebFeature, ...WebFeature[]] = [quiz, ask, chat, plan, split, dm, bug];
