// Tên gợi ý ở màn hình chính: tên láy lầy lội và tự khen tỉnh bơ. Thêm bớt thoải mái, mỗi tên tối đa 30 ký tự.
export const SILLY_NAMES = [
  // Nói lái
  "hâm và vô tư",
  "duyên và có tầm",
  "hiền và có tâm",
  "hiền và có tư",
  "hiền và có tôi",
  // Nhại tên người nổi tiếng: chỉ chơi chữ vô hại, không ghép chuyện tục hay chê bai.
  // Có ai phàn nàn thì xóa dòng đó rồi deploy lại.
  "huấn hoa hoè",
  "số pii tiên",
  "xiin hết mực",
  "độ mì cay",
  "trấn thành khẩn",
  "sơn tùng hết pin",
  // Láy và tự khen
  "linh lắm lông",
  "gái tốt bẩm sinh",
  "đẹp trai hài hước tên Huy",
  "trai ngoan có giấy chứng nhận",
  "đẹp trai có hai trái dứng",
  "gái nhà lành hay chửi thề",
  "đẹp người xấu tính",
  "người lì hợp tính",
  "thần cồn",
  "đạo ù ù"
];

/** Rút tên như chia bài: đi hết một lượt rồi mới trộn lại. left là các tên chưa ra trong lượt này. */
export function drawName(left: string[], last = ""): { name: string; left: string[] } {
  let deck = left.filter((n) => SILLY_NAMES.includes(n)); // bỏ tên đã bị xóa khỏi danh sách
  if (!deck.length) {
    deck = [...SILLY_NAMES];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    if (deck[0] === last) deck.push(deck.shift()!); // lượt mới không mở đầu bằng tên vừa hiện
  }
  return { name: deck[0]!, left: deck.slice(1) };
}
