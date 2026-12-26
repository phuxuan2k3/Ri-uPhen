import type { ApiFeature } from "../core/api.ts";
import { chat } from "../features/chat/api/index.ts";
import { quiz } from "../features/quiz/api/index.ts";

/** Thêm app mới: một dòng import, một chỗ trong danh sách. */
export const FEATURES: ApiFeature[] = [quiz, chat];
