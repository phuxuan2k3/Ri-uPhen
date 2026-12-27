import type { ComponentType, ReactNode } from "react";
import type { Insight } from "../insight.ts";

/** Một tin trong trang Thông báo. */
export interface Notice {
  /** Cách đây bao lâu (mili giây), tính theo giờ máy chủ. Khung xếp mọi app theo số này. */
  age: number;
  href: string;
  text: ReactNode;
  unread: boolean;
  /** Mã sự kiện khi chạm. */
  track: string;
}

/** Phần giao diện của một app. Khai trong app/features.ts. */
export interface WebFeature {
  name: string;
  /** Một dòng giới thiệu dưới nút mở app. */
  tagline: string;
  /** Hình trong ô icon ở màn hình chính. */
  Icon: ComponentType;
  /** Không hiện trong lưới app ở màn hình chính. */
  hidden?: boolean;
  /** Màn đầu của app. */
  path: string;
  /** Các màn: [đường dẫn, màn]. Tham số trong đường dẫn được đưa vào props, ví dụ "/q/:id". */
  routes: [string, (params: Record<string, string>) => ReactNode][];
  /** Số tin mới hiện trên icon. */
  useBadge?: () => number;
  /** Số tin chưa xem chỉ hiện trên icon app, không làm chuông kêu. */
  useCount?: () => number;
  /** Hook lấy tin của app cho trang Thông báo. Gọi là tính đã xem. */
  useNotices?: () => { items: Notice[]; error: string };
  /** Một câu ở chân trang khi đang trong app, ví dụ bao lâu thì xóa dữ liệu. */
  footer?: string;
  /** Chiếm trọn màn hình, tự cuộn bên trong, không có chân trang. Chiều cao theo --view-height để bàn phím không che. */
  /** true là mọi màn, hoặc một hàm chọn theo đường dẫn. */
  fill?: boolean | ((path: string) => boolean);
  /** Mã sự kiện và phễu để soi hành vi. Bỏ trống thì vẫn có số liệu chung. */
  insight?: Insight;
  /** Chạy một lần lúc mở trang. */
  start?: () => void;
}
