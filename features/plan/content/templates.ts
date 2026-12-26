export const KINDS = ["nhau", "caphe", "phuot", "banh", "khac"] as const;
export type Kind = (typeof KINDS)[number];

export interface Template {
  label: string;
  hint: string;
  /** Tên kèo điền sẵn. */
  title: string;
  /** Tám giờ để chạm nhanh. */
  hours: number[];
  /** Mốc điền sẵn: [vị trí trong quickDays, giờ]. */
  picked: [day: number, hour: number][];
  /** Gợi ý mờ trong ô nhập chỗ. */
  place: string;
}

/** Mẫu kèo. Thêm bớt thoải mái, mỗi mẫu tối đa 5 mốc điền sẵn. */
export const TEMPLATES: Record<Kind, Template> = {
  nhau: { label: "Nhậu", hint: "Một ly thôi, hứa", title: "Nhậu một ly thôi", hours: [16, 17, 18, 19, 20, 21, 22, 23], picked: [[1, 19], [2, 19], [3, 18]], place: "Quán ốc đầu hẻm" },
  caphe: { label: "Cà phê", hint: "Ngồi tám tới khi quán đuổi", title: "Cà phê tám chuyện", hours: [7, 8, 9, 10, 14, 16, 19, 20], picked: [[1, 19], [2, 9], [3, 9]], place: "Quán có mèo" },
  phuot: { label: "Đi phượt", hint: "Xách balo lên rồi tính", title: "Phượt một chuyến", hours: [4, 5, 6, 7, 8, 9, 13, 14], picked: [[2, 5], [3, 5]], place: "Vũng Tàu" },
  banh: { label: "Đá banh", hint: "Thiếu đúng một chân", title: "Đá banh, thiếu đúng một chân", hours: [5, 6, 16, 17, 18, 19, 20, 21], picked: [[1, 18], [2, 17], [3, 17]], place: "Sân sau trường" },
  khac: { label: "Kèo khác", hint: "Rủ gì cũng được", title: "", hours: [8, 10, 12, 14, 16, 18, 19, 20], picked: [[1, 19], [2, 19], [3, 19]], place: "Nhà thằng nào gần" },
};
