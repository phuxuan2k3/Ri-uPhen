# Quy ước cho người và agent phát triển Rieuphen

Mỗi app nằm trọn trong một folder `features/<app>/`. Làm app nào thì **chỉ sửa folder của app đó**, để nhiều người làm cùng lúc không đụng nhau.

```
app/                 khung: màn hình chính, thanh trên cùng, theme, danh sách app (app/features.ts)
core/                đồ dùng chung: core/text.ts, core/api.ts (máy chủ), core/web/ (giao diện)
worker/              cổng vào máy chủ, danh sách app (worker/features.ts)
features/quiz/       app mẫu, xem nó khi làm app mới
  shared.ts          kiểu dữ liệu và luật, dùng ở cả hai phía
  web/index.tsx      khai app: tên, icon, đường dẫn, các màn (kiểu WebFeature)
  api/index.ts       khai API, trang có thẻ xem trước, việc dọn mỗi giờ (kiểu ApiFeature)
  content/ test/ scripts/
migrations/          cơ sở dữ liệu, dùng chung cho mọi app
```

## Thêm app mới

Đọc `features/<app>/PRD.md` trước. Chỉ bắt đầu khi dòng trạng thái ghi "đã duyệt". PRD không nói rõ thì hỏi, đừng tự thêm tính năng.

1. Tạo `features/<app>/` theo khuôn trên.
2. Thêm app vào `app/features.ts` và `worker/features.ts`, mỗi nơi hai dòng.
3. Đặt đường dẫn giao diện là `/<app>/...`, API là `/api/<app>/...`, khóa lưu trên máy là `<app>:...`, tên bảng bắt đầu bằng `<app>_`.

## Luật chung

- App không import từ app khác. Hai app cùng cần thì chuyển lên `core/`.
- Tìm trong `core/` trước khi viết hàm mới. Đã có: gọi API, lưu máy, chia sẻ, haptic, vuốt lùi, chuyển màn, nén ảnh, danh sách rê tay, con cua, vẽ phiếu (`core/web/ticket.ts`), thông báo đẩy (`core/push.ts` ở máy chủ, `addPushTargets` ở giao diện), ghi hành vi (`core/web/track.ts`), ghi số liệu vận hành (`core/metrics.ts`).
- `app/`, `core/`, `worker/` ảnh hưởng mọi app: sửa ít, nói rõ trong báo cáo, và chạy bài thử của mọi app.
- Migration: thêm file mới tên `<ngày giờ>_<app>_<việc>.sql`, ví dụ `202612281030_split_init.sql`. Không sửa file đã chạy.
- Màu chỉ lấy từ token trong `app/styles.css`. Điện thoại trước, ít nút, chữ đời thường.
- Không deploy và không chạy lệnh có `--remote` khi chủ dự án chưa đồng ý. Merge vào `main` là tự deploy, nên merge cũng cần đồng ý.

## Soi hành vi

App mới có số liệu chung ngay (chuyển màn, chạm, lùi, lỗi, gọi API hỏng). Để đọc được tên và có phễu riêng, xem mẫu `features/quiz/insight.ts` rồi làm bốn việc:

1. Tạo `features/<app>/insight.ts` xuất một biến kiểu `Insight`: `id` là tên folder; `screens` là mọi đường dẫn trong `routes` kèm tên; `events` là mã nút và mã việc, bắt đầu bằng `<app>-`; `api`, `funnels`, `goals`, `ends` nếu có.
2. Thêm `insight` vào cả hai chỗ khai app: `web/index.tsx` và `api/index.ts`.
3. Gắn `data-track="<mã>"` lên nút, hoặc lên thẻ bọc cả một danh sách. Việc không phải cú bấm (gửi form xong, có link) thì gọi `track("<mã>")`. Màn dùng `useScreens` với số thứ tự thì màn con tự ghi; màn khác thì gọi `trackPart("ten")` và khai `"/duong/:dan#ten"` trong `screens`. Nút sinh ra để bấm liên tục thì thêm `data-fast`.
4. Ngưỡng và gợi ý sửa: thêm dòng theo `id` của goal hoặc mã màn vào `features/insight/content/rules.ts`. Không thêm thì dùng mức chung.

- Mã là chữ viết sẵn trong code. Không bao giờ ghép tên, nội dung, số tiền hay mã phòng vào mã. Mã không khai thì máy ghi thành "nút không tên", máy chủ bỏ.
- Sửa xong một chỗ theo `/soi` và đưa lên thì thêm một dòng vào `MILESTONES` trong `rules.ts`, biểu đồ sẽ vẽ vạch để so trước sau.
- Bài thử tự động không được tính vào số liệu: đặt `localStorage["insight:off"] = "test"` trước khi mở trang (`context.addInitScript`, xem `features/quiz/test/e2e.mjs`). Trình duyệt tự nhận là đang chạy bằng máy (`navigator.webdriver`) cũng bị bỏ. Muốn thử chính phần ghi thì đặt `"0"`.
- Máy của chủ dự án: mở `/soi` đúng khóa một lần trên trình duyệt đó là tự bị loại. Mỗi trình duyệt làm một lần, kể cả trình duyệt trong Zalo; hoặc bật "Đừng ghi hành vi của tôi" ở trang quyền riêng tư.
- Khóa vào `/soi` là secret `INSIGHT_KEY`, tạo chuỗi dài ngẫu nhiên rồi chạy `npx wrangler secret put INSIGHT_KEY`. Thiếu thì `/soi` báo chưa cấu hình. Chạy ở máy thì thêm `--var INSIGHT_KEY:<khóa thử>` vào `npx wrangler dev`.

- Các app phải khớp nhau. Thông báo là phần chung, app nào cũng phải có: chuông trong app (`useBadge`, `useNotices`), báo về máy (`sendPush`, `addPushTargets`) và nút bật (`PushToggle`) ngay tại màn của chủ.

## Ghi số liệu

Mọi lượt API và trang đã được đếm sẵn ở `worker/measure.ts`, app mới chỉ cần khai `name` trong `ApiFeature`. Muốn ghi thêm thì gọi ở máy chủ, không cần `await`, không bao giờ ném lỗi:

```ts
recordMetric(env, { app: "chat", name: "chat_messages", value: 12 });
```

- `name` và `detail` là chữ cố định, không dấu, viết sẵn trong code. Không ghi mã, tên người, nội dung hay đường dẫn thật.
- Gói miễn phí nhận 100.000 điểm mỗi ngày: gom lại rồi ghi, đừng ghi theo từng tin.
- Grafana đang chờ các tên này:
  - `chat_messages`: số tin của một phòng từ lần ghi trước, ghi nhiều nhất mỗi phút một lần.
  - `chat_online`: số người đang nối trong một phòng, mỗi phút một lần khi phòng có hoạt động. Không đánh thức phòng đang ngủ chỉ để ghi.
  - `client_error`: một lượt mở gặp lỗi trên máy người dùng, mỗi lượt mở ghi nhiều nhất một lần; `detail` là tên API theo mẫu và loại lỗi.
- Thêm số liệu mới thì thêm biểu đồ trong `features/monitor/grafana/dashboard.json`. Không đổi thứ tự cột trong `core/metrics.ts`.

## Git

Mỗi tính năng một nhánh và một pull request vào `main`. Không commit thẳng lên `main`. Repo công khai: không đưa khóa, thông tin cá nhân hay tên máy vào code.

## Kiểm tra trước khi báo xong

GitHub chỉ chạy bài nhanh. Sửa quiz, chat, `core/` hay thứ liên quan iPhone thì tự chạy `features/<app>/test/e2e.mjs` ở máy, thêm `iphone` ở cuối lệnh để thử iPhone.

```sh
npm run build && npm test
npm run test:e2e                      # cần máy chủ đang chạy
```

Mỗi agent nên có một bản sao dự án riêng (git worktree) và một cổng riêng, vì bản build và cơ sở dữ liệu trên máy nằm trong folder dự án:

```sh
npm run build && npm run db:local && npx wrangler dev --port 8788
node features/quiz/test/e2e.mjs http://localhost:8788
INSIGHT_KEY=<khóa thử> node features/insight/test/e2e.mjs http://localhost:8788   # máy chủ chạy với --var INSIGHT_KEY:<khóa thử>
```
