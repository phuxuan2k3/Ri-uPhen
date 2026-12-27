/** Năm cảm xúc thả vào tin nhắn. Mục đầu vẽ bằng con cua của app. */
export const REACTIONS = [
  { label: "Cua khen", emoji: "" },
  { label: "Cười xỉu", emoji: "😂" },
  { label: "Thương", emoji: "❤️" },
  { label: "Khóc thét", emoji: "😭" },
  { label: "Chết lặng", emoji: "💀" },
] as const;

/** Ai thả cái gì. */
export interface Reactor { name: string; r: number }

/** "3 cười xỉu, 1 thương" cho trình đọc màn hình. */
export const reactsLabel = (reacts: number[]) => reacts.map((n, i) => (n ? `${n} ${REACTIONS[i]!.label.toLowerCase()}` : "")).filter(Boolean).join(", ");
