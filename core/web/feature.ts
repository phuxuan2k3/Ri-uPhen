import type { ComponentType, ReactNode } from "react";

/** Phần giao diện của một app. Khai trong app/features.ts. */
export interface WebFeature {
  name: string;
  /** Một dòng giới thiệu dưới nút mở app. */
  tagline: string;
  /** Hình trong ô icon ở màn hình chính. */
  Icon: ComponentType;
  /** Màn đầu của app. */
  path: string;
  /** Các màn: [đường dẫn, màn]. Tham số trong đường dẫn được đưa vào props, ví dụ "/q/:id". */
  routes: [string, (params: Record<string, string>) => ReactNode][];
  /** Số tin mới hiện trên icon. */
  useBadge?: () => number;
  /** Nút thêm vào thanh góc phải. */
  Toolbar?: ComponentType;
  /** Chạy một lần lúc mở trang. */
  start?: () => void;
}
