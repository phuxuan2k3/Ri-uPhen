import type { ApiFeature } from "../core/api.ts";
import { ask } from "../features/ask/api/index.ts";
import { dm } from "../features/dm/api/index.ts";
import { bug } from "../features/bug/api/index.ts";
import { chat } from "../features/chat/api/index.ts";
import { plan } from "../features/plan/api/index.ts";
import { insight } from "../features/insight/api/index.ts";
import { quiz } from "../features/quiz/api/index.ts";
import { split } from "../features/split/api/index.ts";

/** Thêm app mới: một dòng import, một chỗ trong danh sách. */
/** Các app người dùng chơi: bảo trì được từng cái. */
export const APPS: ApiFeature[] = [quiz, chat, plan, split, ask, dm];
export const FEATURES: ApiFeature[] = [...APPS, bug, insight(APPS)];
