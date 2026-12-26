import type { ComponentType, ReactNode } from "react";
import type { Insight } from "../insight.ts";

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
  /** Các tin của app trong trang Thông báo. Không có tin thì không vẽ gì. Mở ra là tính đã xem. */
  Notices?: ComponentType;
  /** Một câu ở chân trang khi đang trong app, ví dụ bao lâu thì xóa dữ liệu. */
  footer?: string;
  /** Chiếm trọn màn hình, tự cuộn bên trong, không có chân trang. Chiều cao theo --view-height để bàn phím không che. */
  fill?: boolean;
  /** Mã sự kiện và phễu để soi hành vi. Bỏ trống thì vẫn có số liệu chung. */
  insight?: Insight;
  /** Chạy một lần lúc mở trang. */
  start?: () => void;
}
