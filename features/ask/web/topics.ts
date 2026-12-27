// Chủ đề gợi ý cho link hỏi lén. Người tạo bấm xáo thì ra một cái, không bấm thì để trống.
export const TOPICS = [
  "Chuyện tình yêu", "Người yêu cũ", "Crush của tôi", "Sự nghiệp", "Lương bổng", "Deadline dí", "Tiền đâu mà tiêu", "Bao giờ cưới",
  "Nói xấu tôi đi", "Ấn tượng đầu tiên", "Điều bạn chưa dám nói", "Gia đình hối thúc", "Học hành thi cử", "Tính xấu của tôi", "Gu của tôi", "Tương lai mịt mù",
];
export const randomTopic = (last: string) => { const rest = TOPICS.filter((t) => t !== last); return rest[Math.floor(Math.random() * rest.length)]!; };
