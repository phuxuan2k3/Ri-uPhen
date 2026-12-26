import type { WebFeature } from "../core/web/feature.ts";
import { chat } from "../features/chat/web/index.tsx";
import { plan } from "../features/plan/web/index.tsx";
import { quiz } from "../features/quiz/web/index.tsx";
import { split } from "../features/split/web/index.tsx";

/** Thêm app mới: một dòng import, một chỗ trong danh sách. App đầu tiên được hiện to nhất. */
export const FEATURES: [WebFeature, ...WebFeature[]] = [quiz, chat, plan, split];
