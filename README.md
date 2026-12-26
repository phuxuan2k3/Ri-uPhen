# RiêuPhen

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
```

## Sửa ở đâu

- `features/quiz/`: app RiêuPhen. Bộ câu hỏi ở `content/templates.ts`, giới hạn và lời phê ở `shared.ts`, hình phiếu ở `web/ticket.ts`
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

App Chia tiền:

```sh
npm run stats:split   # số nhóm, nhóm có từ 2 người mở link, nhóm có người bấm "Chuyển rồi"
npx wrangler d1 execute quiz-db --remote --command "DELETE FROM split_groups WHERE id = 'MÃ_NHÓM'"   # gỡ nhóm
node features/split/test/e2e.mjs http://localhost:8787   # cả luồng trên Chrome
```

Số liệu chỉ tính quiz đang còn: quiz tự xóa sau 1 ngày không ai làm (tối đa 30 ngày).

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
