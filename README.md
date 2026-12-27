# Rieuphen

Tạo quiz về bản thân, gửi link cho bạn bè, chấm điểm và phát "phiếu hiểu bạn".

React + Vite + Tailwind ở giao diện, Hono trên Cloudflare Workers ở API, Cloudflare D1 (SQLite) lưu dữ liệu.

## Chạy trên máy

```sh
npm install
npm run dev        # http://localhost:8787, giống môi trường thật
npm run dev:ui     # chạy thêm ở cửa sổ khác khi sửa giao diện: http://localhost:5173
```

## Kiểm tra

```sh
npm test           # chấm điểm, kiểm tra dữ liệu, API
npm run test:e2e   # cả luồng trên Chrome, cần `npm run dev` đang chạy
node features/chat/test/e2e.mjs   # Chợ Phèn, khoảng 3 phút
```

## Sửa ở đâu

- `features/quiz/`: app Rieuphen. Bộ câu hỏi ở `content/templates.ts`, giới hạn và lời phê ở `shared.ts`, hình phiếu ở `web/ticket.ts`
- `features/bug/`: nút báo lỗi trên thanh công cụ. Giới hạn ở `shared.ts`, xem và xử lý bằng `npm run bugs` (cách dùng ở đầu `scripts/bugs.mjs`)
- `features/chat/`: app Chợ Phèn. Giới hạn ở `shared.ts` và `api/rules.ts`, phòng chat ở `api/room.ts`, tên phòng gợi ý ở `content/rooms.ts`
- `features/dm/`: DM giữa hai người. Xem `PRD.md`; hồ sơ và ảnh đại diện dùng chung ở `core/people.ts`
- `features/ask/`: app Hỏi Lén (hỏi ẩn danh, kèm ảnh hoặc ghi âm). Xem `PRD.md`; luật và giới hạn ở `shared.ts`
- `features/split/`: app Chia tiền. Luật chia ở `shared.ts`, mã QR ở `web/vietqr.ts`, danh sách ngân hàng ở `content/banks.ts`, câu cua nói ở `content/lines.ts`
- `core/names.ts`: tên gợi ý
- `app/`: màn hình chính, theme
- `core/`: đồ dùng chung cho mọi app

Cách thêm app mới và chia việc cho nhiều người: xem `CLAUDE.md`.

Đổi file trong `migrations/` thì thêm file mới, đừng sửa file đã chạy.

## Deploy lần đầu

```sh
npx wrangler login
npx wrangler d1 create quiz-db   # chép database_id vào wrangler.jsonc
npm run deploy
```

Lần sau chỉ cần `npm run deploy`. Đổi `name` trong `wrangler.jsonc` trước lần đầu nếu muốn địa chỉ khác.

## Vận hành

```sh
npm run stats      # số quiz, lượt mở, lượt làm xong, mỗi quiz kéo về bao nhiêu quiz mới
npm run reports    # quiz bị báo cáo
npx wrangler d1 execute quiz-db --remote --command "UPDATE quizzes SET hidden = 1 WHERE id = 'MÃ_QUIZ'"   # gỡ quiz
```

Số liệu quiz chỉ tính quiz đang còn: quiz tự xóa sau 1 ngày không ai làm (tối đa 30 ngày).

App Chia tiền:

```sh
npm run stats:split   # số nhóm, nhóm có từ 2 người mở link, nhóm có người bấm "Chuyển rồi"
npx wrangler d1 execute quiz-db --remote --command "DELETE FROM split_groups WHERE id = 'MÃ_NHÓM'"   # gỡ nhóm
node features/ask/test/e2e.mjs http://localhost:8787     # tạo hộp, hỏi kèm ảnh và ghi âm, trả lời
node features/split/test/e2e.mjs http://localhost:8787   # cả luồng trên Chrome
```

### Bảo trì từng app

Mở `/admin` trên bản thật, nhập khóa, mục Bảo trì ở đầu trang: bấm Bảo trì hoặc Mở lại. App đang bảo trì thì màn của nó hiện thông báo, API trả 503, phòng chat đóng kết nối. Có tác dụng sau tối đa khoảng một phút. Việc dọn dữ liệu và nhắc hẹn mỗi giờ vẫn chạy.
Khóa là secret `INSIGHT_KEY` (chung với phần soi hành vi): `npx wrangler secret put INSIGHT_KEY`. Sai 5 lần thì chờ 15 phút.

### Chợ Phèn

Chạy `npx wrangler login` một lần trước. Công tắc, gỡ tin và từ chặn có tác dụng trong vòng một phút, không cần deploy.

```sh
# Tắt, bật phòng chung (đổi 'off' thành 'on')
npx wrangler d1 execute quiz-db --remote --command "UPDATE chat_config SET value = 'off' WHERE key = 'public_room'"
# Tắt hai bot của phòng chung (bật lại thì đổi thành 'on')
npx wrangler d1 execute quiz-db --remote --command "INSERT OR REPLACE INTO chat_config (key, value) VALUES ('bots', 'off')"
# Xem 50 tin bị báo cáo gần nhất (giữ 7 ngày). hidden = 1 là đã tự ẩn vì đủ 3 người báo
npx wrangler d1 execute quiz-db --remote --command="$(cat features/chat/scripts/reports.sql)"
# Gỡ một tin, lấy MÃ_TIN ở cột id của lệnh trên
npx wrangler d1 execute quiz-db --remote --command "UPDATE chat_reports SET removed = 1 WHERE id = 'MÃ_TIN'"
# Từ chặn: xem, thêm, bỏ
npx wrangler d1 execute quiz-db --remote --command "SELECT word FROM chat_words"
npx wrangler d1 execute quiz-db --remote --command "INSERT INTO chat_words (word) VALUES ('từ mới')"
npx wrangler d1 execute quiz-db --remote --command "DELETE FROM chat_words WHERE word = 'từ mới'"
# Số phòng có từ 3 người nhắn (rooms3), số người quay lại phòng vào ngày khác (back)
npx wrangler d1 execute quiz-db --remote --command="$(cat features/chat/scripts/stats.sql)"
```

- Muốn gỡ một tin chưa ai báo cáo: bấm "Báo cáo tin này" trong phòng, tin sẽ có trong danh sách kèm mã. Gỡ được khi tin còn trong phòng (24 giờ, 100 tin gần nhất).
- Từ chặn viết có dấu thì chỉ khớp khi gõ đúng dấu hoặc không dấu. Từ viết không dấu thì khớp mọi kiểu dấu, nên `trai bao` sẽ chặn nhầm cả "trái bao nhiêu". Cân nhắc trước khi thêm từ không dấu.

## Tự deploy

Đẩy code lên `main` là GitHub chạy các bài thử nhanh (khoảng hơn một phút), đạt hết thì tự cập nhật cơ sở dữ liệu và deploy (`.github/workflows/deploy.yml`). Trượt thì không deploy. Pull request chỉ chạy bài thử.

Cài một lần:

1. Cloudflare > My Profile > API Tokens > Create Token, chọn mẫu *Edit Cloudflare Workers*. Thêm quyền *Account > D1 > Edit*, chọn đúng tài khoản, *Zone Resources* chọn *All zones from an account*.
2. GitHub > repo này > Settings > Secrets and variables > Actions > New repository secret, tên `CLOUDFLARE_API_TOKEN`, dán token vào. Thêm secret `CLOUDFLARE_ACCOUNT_ID` là mã tài khoản, xem bằng `npx wrangler whoami`.

Bản mới hỏng thì quay về bản trước bằng `npx wrangler rollback`.

## Theo dõi sức khỏe

Xem và báo động bằng Grafana Cloud (gói miễn phí). Thiếu token thì app vẫn chạy bình thường, chỉ không có số liệu CPU và hạn mức.

**Cài một lần**

1. Cloudflare: tạo token chỉ có quyền *Account Analytics: Read*, rồi đưa cho Worker:
   ```sh
   npx wrangler secret put CF_ANALYTICS_TOKEN
   npx wrangler secret put CF_ACCOUNT_ID       # 32 ký tự trong địa chỉ trang quản trị Cloudflare
   ```
2. Grafana: cài plugin *Altinity plugin for ClickHouse*, tạo service account quyền Admin và lấy token.
3. Đặt `GRAFANA_URL`, `GRAFANA_TOKEN`, `CF_ANALYTICS_TOKEN`, `CF_ACCOUNT_ID` trong môi trường của máy (không ghi vào file trong repo), thêm `ALERT_EMAIL` là nơi nhận báo động. Grafana miễn phí chỉ gửi email được cho người có tài khoản trong Grafana đó.
4. Deploy, đợi hơn một giờ cho lần dọn đầu tiên chạy xong, rồi:
   ```sh
   npm run monitor:grafana              # thử một luật báo động, chạy được mới dựng bảng và luật. Chạy lại không tạo trùng
   npm run monitor:grafana -- --check   # thử từng truy vấn
   ```

**Thử báo động:** `npx wrangler secret put MONITOR_TEST` (gõ gì cũng được) thì mỗi 10 phút có 100 lượt lỗi giả tên `/thu-bao-dong`. Xong thì `npx wrangler secret delete MONITOR_TEST`, Grafana sẽ báo hết lỗi.

**Sửa bảng, luật:** sửa file trong `features/monitor/grafana/` rồi chạy lại lệnh trên. Sửa thẳng trong Grafana sẽ bị ghi đè.

**Tắt**

- Tắt báo động và bảng: `npm run monitor:grafana -- --remove`
- Ngừng ghi số liệu: bỏ `analytics_engine_datasets` và lịch `*/10 * * * *` trong `wrangler.jsonc` rồi deploy
- Ngừng gọi thử link mỗi 15 phút: tắt workflow *Kiểm tra link* trong tab Actions trên GitHub. GitHub cũng tự tắt lịch này khi repo công khai 60 ngày không có thay đổi, lúc đó bật lại ở cùng chỗ

## Địa chỉ rieuphen.pages.dev

`pages/` là lớp chuyển tiếp sang Worker, link `workers.dev` vẫn chạy như cũ. Chỉ cần đưa lên lại khi sửa `pages/`:

```sh
cd pages && npx wrangler pages deploy
```
