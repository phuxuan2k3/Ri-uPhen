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
