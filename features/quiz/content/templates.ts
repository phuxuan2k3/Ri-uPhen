import type { Kind, TemplateQuestion } from "../shared.ts";

// Bộ câu hỏi mẫu. Sửa, thêm, xóa thoải mái ở đây; 6 câu đầu mỗi bộ được chọn sẵn,
// các câu còn lại được gợi ý khi thêm câu.
export const TEMPLATES: Record<Kind, TemplateQuestion[]> = {
  // Câu đố trend, có sẵn đáp án (correct tính từ 0). Cập nhật 27/12/2026 theo bài tổng kết của
  // Tiền Phong, Hoa Học Trò, FPT. Trend nhanh cũ, nên thay định kỳ.
  trend: [
    {
      image: "meme-khoe",
      text: "Ác mà còn khoe nữa! Mình về là nó mừng đầu tiên đó!",
      options: ["Là sao không hiểu", "Không phải đâu hiểu lầm", "Dạ gỗ xà cừ ạ", "Không biết"],
      correct: 2
    },
    {
      image: "meme-tui-mu",
      text: "Flex nhẹ cái túi mù vừa khui được secret mà cả đám bạn trầm trồ:",
      options: ["Tôi tưởng ai cũng có chứ ta", "Có gì đâu mà căng", "Hàng hiếm khó tìm lắm", "Mua đại cho vui thôi"],
      correct: 0
    },
    {
      image: "meme-bo-vai",
      text: "Chị Bờ Vai: 'Chị nói em à?' — Vế sau làm nên thương hiệu:",
      options: ["Chị nói ai kệ chị", "Ủa ai mượn nói?", "Em xin lỗi chị nha", "Em block luôn, vô duyên!"],
      correct: 3
    },
    {
      image: "meme-phuot",
      text: "2h sáng bị thằng bạn rủ đi phượt hoặc chốt kèo bất ổn:",
      options: ["Thôi mệt lắm không đi đâu", "Ai sợ thì đi về", "Để mai tính tiếp nha", "Chơi tới bến luôn bạn ơi"],
      correct: 1
    },
    {
      image: "meme-niche",
      text: "Lướt Threads thấy bài viết ghi 'gu nhạc này khá niche', tức là sao?",
      options: ["Nhạc buồn suy sụp", "Đại trà, đi đâu cũng nghe", "Kén người nghe, gu riêng ít đụng hàng", "Nhạc cũ rích lỗi thời"],
      correct: 2
    },
    {
      image: "meme-noi-da-ga",
      text: "Xem xong một tập phim hoặc nghe beat nhạc cuốn tới mức nổi da gà thì khen:",
      options: ["Siêu peak", "Hơi sượng", "Khá flop", "Quá suy"],
      correct: 0
    },
    {
      image: "meme-vap-te",
      text: "Vừa vấp té trước mặt crush, quê xịt keo nhưng vẫn phải giữ thần thái:",
      options: ["Cứu tui trời ơi", "Ngại quá đi mất", "Thôi xong phim rồi", "Chan đê!"],
      correct: 3
    },
    {
      image: "meme-du-an-ma",
      text: "Trên Threads, cụm từ 'dự án ma' dùng để khịa mấy đứa hay:",
      options: ["Thức khuya cày phim kinh dị", "Lên kế hoạch cho cố rồi để đó không làm", "Đi phỏng vấn bị công ty bùng kèo", "Đăng bài không ai thèm thả tim"],
      correct: 1
    },
    {
      image: "meme-deadline",
      text: "Tới hạn deadline nhưng lười, dân TikTok hay bật cam quay trend 'học đến khi...' cái gì?",
      options: ["Hết pin điện thoại", "Cây nến cháy hết", "Đá tan", "Que kem chảy nước"],
      correct: 2
    },
    {
      image: "meme-tieu-roi",
      text: "Crush nhắn tin 'Ôi tiêu rồi', tưởng nó gặp chuyện nhưng thật ra ý là:",
      options: ["Tôi yêu rồi", "Rớt môn chắc rồi", "Tôi mệt mỏi rồi", "Hết tiền trả nợ rồi"],
      correct: 0
    },
    {
      image: "meme-tieng-trung",
      text: "Đang nói chuyện bình thường tự nhiên nó bảo 'Yếu tiếng Trung', tức là nó đang:",
      options: ["Chê mình phát âm dở", "Rủ đi học HSK chung", "Khen mình nói tiếng Hoa giỏi", "Thả thính 'trúng tiếng yêu'"],
      correct: 3
    },
    {
      image: "meme-bien-hinh",
      text: "Đăng ảnh hồi xưa phèn chúa xong giật cái cap biến hình cực cháy:",
      options: ["Quá khứ chỉ là dĩ vãng", "Đừng bao giờ khinh thường một bông hoa chưa nở", "Thời tới cản không kịp", "Vịt hóa thiên nga là có thật"],
      correct: 1
    },
    {
      image: "meme-tang-tang",
      text: "Nhạc Tết đi đâu cũng nghe giai điệu 'Tằng tằng tắng tăng' là bài nào?",
      options: ["Chuyện Cũ Bỏ Qua", "Đi Để Trở Về", "Vạn Sự Như Ý", "Tết Đong Đầy"],
      correct: 2
    },
    {
      image: "meme-tong-ket",
      text: "Cuối năm trên Threads ai cũng khoe ảnh nhờ Meta AI tổng kết bằng cú pháp:",
      options: ["Threads Wrapped 2026", "Threads Replay 2026", "Threads Memories 2026", "Threads Recap 2026"],
      correct: 0
    },
    {
      image: "meme-bao-nha",
      text: "Triết lý bất hủ trên TikTok mỗi khi báo nhà: 'Ba mẹ không đầu tư để...'",
      options: ["Con đi du học", "Con lấy chồng sớm", "Con đi báo đời", "Lấy lại tiền"],
      correct: 3
    },
  ],
  friends: [
    {
      image: "meme-keo-7h",
      text: "Kèo 7h tối chốt đơn, thực tế lúc 7h đang làm gì?",
      options: [
        "Ngồi ở quán bấm điện thoại từ 6h45",
        "Vừa bước chân ra khỏi cửa, bảo 'đang tới'",
        "Đang gội đầu, chuẩn bị sấy tóc",
        "Chờ đứa khác nhắn 'tới chưa' mới bắt đầu thay đồ"
      ]
    },
    {
      image: "meme-pin",
      text: "Tình trạng pin điện thoại thường trực trước khi ra đường?",
      options: [
        "Luôn 100%, thiếu 1% cũng thấy bất an",
        "Tầm 40-50%, sống biết đủ là được",
        "Dưới 15% nhưng nhất quyết không mang sạc dự phòng",
        "3% đỏ chót, sống hệ tâm linh tới đâu hay tới đó"
      ]
    },
    {
      image: "meme-sap-nguon",
      text: "Lúc 'sập nguồn' (hết pin xã hội) giữa cuộc vui, dấu hiệu nhận biết là gì?",
      options: [
        "Mặt đơ ra nhìn vô định, ai hỏi gì cười trừ",
        "Cắm mặt lướt TikTok/Threads không nói câu nào",
        "Đứng dậy đi về ngang không báo trước",
        "Không bao giờ sập, càng khuya càng sung"
      ]
    },
    {
      image: "meme-2h-sang",
      text: "2 giờ sáng chưa ngủ, não thường chạy chương trình gì?",
      options: [
        "Overthinking chuyện từ 5 năm trước",
        "Lướt giỏ hàng chốt đơn trong vô thức",
        "Lên kế hoạch 'ngày mai sẽ làm lại cuộc đời'",
        "Ngủ khò từ 11h rồi, ai thức nổi giờ đó"
      ]
    },
    {
      image: "meme-menu",
      text: "Vào quán nước nhìn menu 15 phút, cuối cùng gọi gì?",
      options: [
        "Món quen thuộc 10 lần như 1, không bao giờ đổi",
        "Món nào nghe tên lạ nhất hoặc 'Best Seller'",
        "Gọi y chang người ngồi kế bên cho đỡ nhức đầu",
        "Nước lọc hoặc món rẻ nhất quán vì đang cuối tháng"
      ]
    },
    {
      image: "meme-luong-ve",
      text: "Ting ting lương về tài khoản, hành động đầu tiên trong 5 phút đầu?",
      options: [
        "Trả nợ tín dụng / chuyển khoản cho chủ nợ",
        "Thanh toán sạch giỏ hàng đã ủ mưu cả tháng",
        "Tự thưởng một bữa ăn ra trò cho bõ công đi làm",
        "Cất ngay vào quỹ tiết kiệm không cho bản thân tiêu"
      ]
    },
    {
      image: "meme-group-chat",
      text: "Trong group chat cả đám, đá ở vị trí nào?",
      options: [
        "Tiền đạo cắm: Gửi meme, thả miếng 24/7",
        "Kiến tạo: Chuyên tag tên, khơi mào drama",
        "Thủ môn: Seen hết nhưng chỉ thả haha chứ không rep",
        "Khán giả: 3 ngày mới ngoi lên hỏi 'vụ gì vậy trời?'"
      ]
    },
    {
      image: "meme-du-an-song-con",
      text: "'Dự án ma' trường tồn từ năm này qua năm khác là gì?",
      options: [
        "Giảm cân, độ body để mặc đồ cho cháy",
        "Học ngoại ngữ / đọc hết đống sách đã mua",
        "Ngủ sớm trước 11h đêm để dưỡng nhan",
        "Kèo đi du lịch cùng cả đám hứa từ thời sinh viên"
      ]
    },
    {
      image: "meme-tiktok",
      text: "Cái nết xem TikTok / Reels thuộc hệ nào?",
      options: [
        "Lướt không trượt phát nào, trend gì cũng biết",
        "Chỉ thả tim và lưu lại chứ không bao giờ xem lại",
        "Chuyên gửi video cho bạn bè kèm câu 'giống m nè'",
        "Tối cổ, cả tuần mới mở app một lần"
      ]
    },
    {
      image: "meme-tut-mood",
      text: "Điều gì làm tụt mood nhanh nhất trong 1 nốt nhạc?",
      options: [
        "Đang đói bụng mà phải chờ đồ ăn lâu",
        "Lên đồ lồng lộn xong sát giờ kèo bị hủy",
        "Đang kể chuyện hào hứng thì bị ngắt lời",
        "Bị gọi dậy sớm khi đang ngủ ngon"
      ]
    },
    {
      image: "meme-sieu-nang-luc",
      text: "Nếu được chọn một siêu năng lực vô tri, sẽ chọn cái nào?",
      options: [
        "Ăn cả thế giới không bao giờ mập",
        "Dịch chuyển tức thời để khỏi phải đi làm sớm",
        "Đọc được suy nghĩ của người khác lúc họ đang nói dối",
        "Ngủ 1 tiếng bằng người ta ngủ 8 tiếng"
      ]
    },
    {
      image: "meme-outfit",
      text: "Gu thời trang đi chơi đang nghiêng về phe nào?",
      options: [
        "Quần ống rộng quét đất, càng thùng thình càng thoải mái",
        "Ôm sát tôn dáng, slaying mọi góc chụp",
        "Basic tối giản: Áo thun quần jeans muôn năm",
        "Lên đồ theo tâm trạng, hôm lồng lộn hôm như đi đổ rác"
      ]
    },
    {
      image: "meme-duoc-khen",
      text: "Khi bị khen một cách bất ngờ, phản ứng thật là gì?",
      options: [
        "Ngại xịt keo, cười trừ rồi đánh trống lảng",
        "Tự tin nhận luôn: 'Chuyện, có gì đâu!'",
        "Nghi ngờ nhân sinh: 'Khen thật hay đang khịa đây?'",
        "Khen ngược lại đối phương tới tấp cho huề"
      ]
    },
    {
      image: "meme-huong-noi",
      text: "Mức độ 'hướng nội / hướng ngoại' thực tế?",
      options: [
        "Hướng nội 100%, ở nhà cả tuần không thấy chán",
        "Hướng ngoại toàn phần, ở nhà một mình là héo",
        "Hướng nội với người lạ, hướng ngoại với người quen",
        "Hướng lung tung, tùy thuộc vào số dư tài khoản"
      ]
    }
  
  ],
  couple: [
    {
      image: "meme-chien-tranh-lanh",
      text: "Mỗi lần chiến tranh lạnh, diễn biến thực tế là?",
      options: ["Ngoài mặt 'ổn', trong lòng chờ dỗ", "Nói thẳng 1 lần cho xong", "Gửi clip TikTok làm hòa", "Ngủ một giấc mai quên sạch"]
    },
    {
      image: "meme-hen-ho",
      text: "Kèo date lý tưởng nhất cuối tuần?",
      options: ["Lượn phố ăn vỉa hè", "Nằm nhà cày Netflix, order đồ ăn", "Lên đồ đi ăn tối, chụp 1001 tấm ảnh", "Đi trốn xa thành phố"]
    },
    {
      image: "meme-do-lan-dau",
      text: "Hồi mới tìm hiểu, dính 'cú chí mạng' nào đầu tiên?",
      options: ["Giao diện cuốn, cười cái đổ luôn", "Nói chuyện mặn, quăng miếng nào dính miếng đó", "Tinh tế, nhớ từng chi tiết nhỏ", "Giọng nói ấm, nghe là thấy an toàn"]
    },
    {
      image: "meme-qua-tang",
      text: "Tặng quà gì là trúng tim đen 100%?",
      options: ["Món từng lỡ miệng khen 1 lần", "Ting ting chuyển khoản cho lẹ", "Đồ tự làm / viết thư tay", "Một chuyến đi chơi 2 đứa"]
    },
    {
      image: "meme-an-gi",
      text: "Tới bữa hỏi 'Ăn gì?', câu trả lời cửa miệng?",
      options: ["'Gì cũng được' (nhưng gợi ý thì chê)", "Chốt đơn trong 3 giây", "Gửi nguyên list quán lưu trên TikTok", "'Ăn gì cũng được, miễn là ăn chung'"]
    },
    {
      image: "meme-nhan-tin",
      text: "Tần suất nhắn tin chuẩn gu mỗi ngày?",
      options: ["Update 24/7, thấy con mèo cũng chụp gửi", "Sáng chúc ngày mới, tối call tổng kết", "Bắn meme qua lại thay lời muốn nói", "Gặp mới nói nhiều, nhắn tin lười rep"]
    },
    {
      image: "meme-red-flag",
      text: "Red flag 'nhẹ đô' nhưng hay lặp lại nhất?",
      options: ["Chúa overthinking, hay suy diễn", "Trùm cao su, hẹn giờ này mới gội đầu", "Dỗi ngang không cần lý do", "Não cá vàng, hay quên ngày kỷ niệm"]
    },
    {
      image: "meme-ky-niem",
      text: "Quan điểm về mấy ngày kỷ niệm (100 ngày, Valentine...)?",
      options: ["Phải có hoa, có quà, up story khoe", "Đi ăn bữa ngon là đủ", "Ngày nào vui là kỷ niệm, không câu nệ", "Phải nhắc khéo mới nhớ"]
    },
    {
      image: "meme-du-lich",
      text: "Đi du lịch chung 2 đứa, giữ vai nào?",
      options: ["Tổng thầu: Lo từ vé tới lịch trình", "Nhiếp ảnh gia chụp tới khi ưng", "Giữ quỹ chung và thanh toán", "Khách VIP: Chỉ việc lên đồ xinh đi theo"]
    },
    {
      image: "meme-bua-giai",
      text: "'Bùa giải' làm mềm lòng ngay dù đang cọc?",
      options: ["'Đang đứng dưới nhà rồi nè'", "'Order đồ ăn ngon tới rồi đây'", "Ôm cái là hết giận", "'Thôi lỗi tại anh/em hết'"]
    }
  
  ],
  tet: [
      {
        image: "meme-bao-gio-cuoi",
        text: "Gặp câu hỏi chí mạng 'Bao giờ cưới?', phản xạ tự nhiên là?",
        options: ["'Dạ sang năm' (năm nào cũng nói y chang)", "Cười trừ rồi cắm cúi gắp thức ăn", "Đánh trống lảng sang chuyện lương thưởng", "Chủ động xuống bếp dọn dẹp né từ đầu"]
      },
      {
        image: "meme-mon-tet",
        text: "Món ăn chân ái cứu rỗi tâm hồn ngày Tết?",
        options: ["Bánh chưng / bánh tét chiên giòn", "Thịt kho tàu trứng vịt", "Dưa hành, củ kiệu giải ngán", "Mì gói hoặc bún bò sau 3 ngày ngán thịt"]
      },
      {
        image: "meme-don-nha",
        text: "Lúc cả nhà tổng vệ sinh đón Tết, nhận KPI nào?",
        options: ["Lau dọn bàn ghế, quét mạng nhện", "Rửa bát xuyên mùa Tết", "Chân sai vặt đi chợ hoa, mua đồ lặt vặt", "Trông mấy đứa cháu để người lớn làm việc"]
      },
      {
        image: "meme-giao-thua",
        text: "Thời khắc giao thừa, tọa độ thường trực ở đâu?",
        options: ["Quây quần ở nhà xem Táo Quân / đón giao thừa", "Chen chúc ngoài phố xem pháo hoa", "Đi chùa hái lộc đầu năm", "Đắp chăn ngủ thẳng cẳng từ 10h tối"]
      },
      {
        image: "meme-li-xi",
        text: "Số phận tiền lì xì hồi nhỏ đi về đâu?",
        options: ["Mẹ giữ hộ rồi biến mất vào hư vô", "Đập vào đồ chơi, truyện tranh, quà vặt", "Bỏ ống heo tiết kiệm tới cuối năm", "Bị anh/chị trong nhà 'trấn lột' mất một nửa"]
      },
      {
        image: "meme-mung-1",
        text: "Sáng Mùng 1 Tết, mở mắt dậy lúc mấy giờ?",
        options: ["Trước 7h sáng, lên đồ chỉnh tề đón khách", "Tầm 8-9h, dậy ăn sáng rồi tính tiếp", "Gần trưa mới lọ mọ bước chân xuống giường", "Chỉ dậy khi nghe tiếng khách chúc Tết dưới nhà"]
      },
      {
        image: "meme-khay-mut",
        text: "Nhìn khay mứt Tết, tay tự động bốc món nào trước?",
        options: ["Hạt hướng dương, hạt dưa cắn cho vui miệng", "Khô gà, khô bò lá chanh", "Bánh kẹo, sô-cô-la ngoại nhập", "Mứt dừa, mứt gừng truyền thống"]
      },
      {
        image: "meme-het-tet",
        text: "Hết kỳ nghỉ Tết, điều gì làm tụt mood nhất?",
        options: ["Tài khoản về mo sau chuỗi ngày lì xì", "Hết chuỗi ngày ngủ nướng không cần báo thức", "Phải xách vali quay lại guồng quay công việc", "Hết đồ ăn ngon mẹ nấu sẵn"]
      },
      {
        image: "meme-chuc-tet",
        text: "Đi chúc Tết họ hàng, nhập vai nhân vật nào?",
        options: ["Hoạt náo viên, bắt chuyện với tất cả mọi người", "Hệ hướng nội: Ngồi một góc lướt TikTok", "Bảo mẫu bất đắc dĩ của tụi nhỏ", "Trốn trong bếp phụ dọn đồ ăn cho đỡ bị hỏi thăm"]
      },
      {
        image: "meme-nam-moi",
        text: "Manifest điều gì mạnh nhất cho năm mới?",
        options: ["Tài chính rủng rỉnh, tiền vào như nước", "Công việc / học tập hanh thông, không deadline dí", "Thoát ế thành công, có người yêu xịn", "Gia đình bình an, sức khỏe dồi dào"]
      }
    
  ],
  custom: [],
};

export const PRESELECTED = 6;
