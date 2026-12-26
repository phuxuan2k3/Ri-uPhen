import type { ApiFeature } from "../core/api.ts";
import { plan } from "../features/plan/api/index.ts";
import { quiz } from "../features/quiz/api/index.ts";
import { split } from "../features/split/api/index.ts";

/** Thêm app mới: một dòng import, một chỗ trong danh sách. */
export const FEATURES: ApiFeature[] = [quiz, plan, split];
