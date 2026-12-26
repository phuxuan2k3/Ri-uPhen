import type { Kind, TemplateQuestion } from "../shared.ts";

// Bộ câu hỏi mẫu. Sửa, thêm, xóa thoải mái ở đây; 8 câu đầu mỗi bộ được chọn sẵn,
// các câu còn lại được gợi ý khi thêm câu.
export const TEMPLATES: Record<Kind, TemplateQuestion[]> = {
  // Câu đố trend, có sẵn đáp án (correct tính từ 0). Cập nhật 27/12/2026 theo bài tổng kết của
  // Tiền Phong, Hoa Học Trò, FPT. Trend nhanh cũ, nên thay định kỳ.
  trend: [
    { text: "Khen gu nhạc \"khá niche\" thường là đang nói về nhạc gì?", options: ["Nhạc rất ít người nghe", "Nhạc ai cũng nghe, nói mỉa cho vui", "Nhạc không lời", "Nhạc thiếu nhi"], correct: 1 },
    { text: "\"Dự án ma\" là gì?", options: ["Phim kinh dị sắp chiếu", "Việc phải làm ban đêm", "Kế hoạch nói hoài mà không làm", "Dự án bí mật"], correct: 2 },
    { text: "\"Farm aura\" là đang làm gì?", options: ["Cố tạo khoảnh khắc trông thật ngầu", "Trồng rau sạch", "Cày game lên cấp", "Đi xem bói"], correct: 0 },
    { text: "Câu \"Em block luôn, vô duyên!\" đến từ phim nào?", options: ["Mai", "Bố già", "Nhà bà Nữ", "Thỏ ơi!!"], correct: 3 },
    { text: "\"Ăm chã húi, bà chã hơm\" nghĩa là gì?", options: ["Ăn chả muối, bà chả ham", "Ông xã thúi, bà xã thơm", "Ông chủ vui, bà chủ hiền", "Anh chả hối, bà chả hờn"], correct: 1 },
    { text: "\"Học đến khi đá tan\" là học tới lúc nào?", options: ["Tới giờ tan học", "Tới khi quán trà đá đóng cửa", "Tới khi ly đá trên bàn tan hết", "Tới khi hết buồn ngủ"], correct: 2 },
    { text: "Quần \"hút chân không\" là quần kiểu gì?", options: ["Ôm sát người", "Ống rộng chạm đất", "Nhiều túi hộp", "Rách gối"], correct: 0 },
    { text: "Trong chuyện tình cảm, bật \"lò vi sóng\" là làm gì?", options: ["Yêu xa", "Mới quen đã cưới", "Giận dỗi vô cớ", "Quay lại với người yêu cũ"], correct: 3 },
    { text: "Được khen \"mai đá chính nhé em\" là vì sao?", options: ["Đá bóng giỏi", "Vừa có câu trả lời quá hay", "Đi làm đúng giờ", "Mặc áo đấu đẹp"], correct: 1 },
    { text: "Trong bình luận, \"phản lưới nhà\" là gì?", options: ["Tự cãi ngược lại ý mình", "Chặn người khác", "Mất mạng giữa chừng", "Đăng nhầm nhóm"], correct: 0 },
    { text: "Bị gọi là \"lốp\" nghĩa là gì?", options: ["Hay đi trễ", "Thích xe cộ", "Người dự bị trong tình cảm", "Nói nhiều"], correct: 2 },
    { text: "\"Suộc\" là từ nào đọc trại đi?", options: ["Shock", "Suit", "Sushi", "Source"], correct: 3 },
  ],
  friends: [
    { text: "Hẹn 7 giờ thì mấy giờ mình có mặt?", options: ["6 giờ 50, chờ sẵn", "Đúng 7 giờ", "7 giờ 30, kèm lý do", "7 giờ mới đi tắm"] },
    { text: "Mình hay gọi món nào nhất ở quán nước?", options: ["Trà sữa full topping", "Cà phê sữa đá", "Trà đào cam sả", "Nước lọc, đang tiết kiệm"] },
    { text: "Buồn thì mình làm gì?", options: ["Ngủ một giấc", "Đi ăn cho đã", "Nhắn cả nhóm than thở", "Im lặng, tự khỏi"] },
    { text: "Đi hát karaoke, mình là ai?", options: ["Người giữ mic cả buổi", "Người chỉ ngồi ăn trái cây", "Người bè cho mọi bài", "Người trốn từ đầu"] },
    { text: "Nhận lương xong, việc đầu tiên mình làm là gì?", options: ["Trả nợ", "Mua đồ đã để sẵn trong giỏ", "Rủ cả nhóm đi ăn", "Chuyển vào tiết kiệm"] },
    { text: "Điều gì làm mình cáu nhanh nhất?", options: ["Đói bụng", "Bị cho leo cây", "Seen mà không rep", "Bị gọi dậy sớm"] },
    { text: "Cuối tuần lý tưởng của mình là gì?", options: ["Nằm nhà cả ngày", "Đi phượt", "Cà phê với bạn bè", "Dọn nhà, nấu ăn"] },
    { text: "Trong nhóm bạn, mình giữ vai gì?", options: ["Người lên kế hoạch", "Người pha trò", "Người nghe tâm sự", "Người hủy kèo phút chót"] },
    { text: "Mình sợ con gì nhất?", options: ["Gián bay", "Rắn", "Chuột", "Không sợ con nào"] },
    { text: "Trúng 100 triệu, mình sẽ làm gì?", options: ["Đi du lịch ngay", "Gửi ngân hàng", "Đưa bố mẹ", "Đổi điện thoại, đổi xe"] },
    { text: "\"Dự án ma\" lớn nhất của mình là gì?", options: ["Giảm cân, đi tập", "Học ngoại ngữ", "Tiết kiệm tiền", "Chuyến đi cùng cả nhóm"] },
    { text: "Mình giống con thú nào nhất?", options: ["Mèo", "Cún", "Thỏ", "Cáo"] },
    { text: "Trong group chat, mình đá vị trí nào?", options: ["Đá chính, rep liên tục", "Kiến tạo cho người khác tấu hài", "Dự bị, chỉ thả tim", "Chuyên phản lưới nhà"] },
    { text: "Mình theo phe quần nào?", options: ["Quét đất, càng rộng càng thích", "Hút chân không, ôm sát", "Tùy hôm", "Quần đùi quanh năm"] },
  ],
  couple: [
    { text: "Giận nhau thì mình thường làm gì?", options: ["Im lặng chờ dỗ", "Nói thẳng luôn", "Làm lành trước", "Đi ngủ, mai tính"] },
    { text: "Kiểu hẹn hò mình thích nhất?", options: ["Ăn vỉa hè, dạo phố", "Xem phim", "Nấu ăn ở nhà", "Đi chơi xa"] },
    { text: "Mình rung động vì điều gì trước tiên?", options: ["Nụ cười", "Giọng nói", "Cách quan tâm", "Khiếu hài hước"] },
    { text: "Món quà làm mình vui nhất?", options: ["Đồ tự tay làm", "Món mình lỡ nhắc một lần", "Một chuyến đi", "Chuyển khoản, khỏi nghĩ"] },
    { text: "Hỏi \"ăn gì\", mình hay trả lời sao?", options: ["\"Gì cũng được\"", "Nói đúng một món", "Đưa ba lựa chọn", "\"Tùy em/anh\""] },
    { text: "Mình muốn được nhắn tin kiểu nào?", options: ["Cả ngày, chuyện gì cũng kể", "Sáng và tối là đủ", "Gọi điện cho nhanh", "Gửi meme là hiểu"] },
    { text: "Tật xấu mình tự nhận là gì?", options: ["Hay ghen", "Hay quên", "Hay dỗi", "Hay trễ giờ"] },
    { text: "Ngày kỷ niệm với mình là gì?", options: ["Phải nhớ, phải có quà", "Ăn một bữa ngon là được", "Nhớ thì vui, quên cũng thôi", "Mình là người hay quên"] },
    { text: "Đi du lịch chung, mình lo phần nào?", options: ["Lên lịch trình", "Chụp ảnh", "Giữ tiền", "Có mặt là quý rồi"] },
    { text: "Câu nào làm mình mềm lòng ngay?", options: ["\"Ăn gì chưa?\"", "\"Anh/em xin lỗi\"", "\"Đang ở dưới nhà nè\"", "\"Để anh/em lo\""] },
  ],
  tet: [
    { text: "Bị hỏi \"bao giờ cưới\", mình trả lời sao?", options: ["\"Dạ sang năm\" (năm nào cũng vậy)", "Cười trừ, gắp thức ăn", "Hỏi ngược lại chuyện khác", "Trốn xuống bếp từ trước"] },
    { text: "Món Tết mình mong nhất?", options: ["Bánh chưng, bánh tét", "Thịt kho trứng", "Giò chả, dưa món", "Mì gói sau ba ngày ngán"] },
    { text: "Việc nhà ngày Tết mình hay nhận?", options: ["Lau dọn nhà cửa", "Rửa chén", "Đi chợ hoa", "Trông mấy đứa nhỏ"] },
    { text: "Đêm giao thừa mình thường ở đâu?", options: ["Ở nhà với gia đình", "Đi xem pháo hoa", "Đi chùa hái lộc", "Ngủ mất tiêu"] },
    { text: "Tiền lì xì hồi nhỏ của mình đi đâu?", options: ["Mẹ giữ giùm, giữ luôn", "Mua đồ chơi, truyện", "Bỏ ống heo", "Ăn quà vặt hết"] },
    { text: "Mùng Một mình dậy lúc mấy giờ?", options: ["Trước 7 giờ", "Khoảng 8-9 giờ", "Gần trưa", "Khi có khách tới"] },
    { text: "Trong khay mứt, mình bốc gì trước?", options: ["Hạt dưa, hạt hướng dương", "Mứt dừa", "Kẹo, sô-cô-la", "Khô bò, khô gà"] },
    { text: "Hết Tết, mình tiếc điều gì nhất?", options: ["Hết được ngủ nướng", "Phải xa nhà", "Hết đồ ăn ngon", "Hết tiền"] },
    { text: "Đi chúc Tết họ hàng, mình là kiểu nào?", options: ["Nói chuyện với mọi người", "Ngồi một góc bấm điện thoại", "Chơi với mấy đứa nhỏ", "Phụ việc trong bếp"] },
    { text: "Điều mình mong nhất trong năm mới?", options: ["Cả nhà khỏe mạnh", "Công việc, học hành thuận lợi", "Có người yêu, chuyện tình êm", "Nhiều tiền hơn"] },
  ],
  custom: [],
};

export const PRESELECTED = 8;
