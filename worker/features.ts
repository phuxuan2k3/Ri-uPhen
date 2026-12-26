import type { ApiFeature } from "../core/api.ts";
import { insight } from "../features/insight/api/index.ts";
import { quiz } from "../features/quiz/api/index.ts";

/** Thêm app mới: một dòng import, một chỗ trong danh sách. */
const APPS: ApiFeature[] = [quiz];
export const FEATURES: ApiFeature[] = [...APPS, insight(APPS)];
