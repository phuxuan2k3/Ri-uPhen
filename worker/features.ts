import type { ApiFeature } from "../core/api.ts";
import { bug } from "../features/bug/api/index.ts";
import { chat } from "../features/chat/api/index.ts";
import { plan } from "../features/plan/api/index.ts";
import { quiz } from "../features/quiz/api/index.ts";
import { split } from "../features/split/api/index.ts";

/** Thêm app mới: một dòng import, một chỗ trong danh sách. */
export const FEATURES: ApiFeature[] = [quiz, chat, plan, split, bug];
