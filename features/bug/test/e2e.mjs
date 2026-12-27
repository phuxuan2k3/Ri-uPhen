// Kiểm tra nút báo lỗi trên trình duyệt thật (cần Google Chrome và app đang chạy).
// node features/bug/test/e2e.mjs [địa chỉ app] [thư mục lưu ảnh chụp] [android|small|iphone]
import assert from "node:assert/strict";
import { chromium, devices, webkit } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:8787";
const shots = process.argv[3];
const mode = process.argv[4] ?? "android";
const live = !base.includes("localhost");
const browser = mode === "iphone" ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
const device = mode === "iphone" ? devices["iPhone 13"] : { ...devices["Pixel 5"], ...(mode === "small" && { viewport: { width: 320, height: 568 } }) };
const errors = [], sent = [];
try {
  const context = await browser.newContext({ ...device, locale: "vi-VN" });
  // Ở máy thì bật ghi hành vi để thử phần gửi kèm các bước; link thật thì không, kẻo lẫn vào số liệu
  await context.addInitScript((off) => { localStorage["insight:off"] = off; localStorage.name = JSON.stringify("Tên Bí Mật"); localStorage.theme ??= "thuong"; }, live ? "test" : "0");
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("Failed to load resource") && errors.push(m.text()));
  page.on("request", (r) => r.url().endsWith("/api/bug/reports") && sent.push(r.postDataJSON()));
  const shot = (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
  const headset = page.getByRole("link", { name: "Báo lỗi" });
  const create = page.getByRole("button", { name: "Gửi yêu cầu mới" });
  const open = { click: async () => { if (!page.url().endsWith("/bug")) await headset.click(); await create.click(); } };
  const sheet = page.getByRole("dialog", { name: "Báo lỗi" });

  // Có ở mọi màn, không đè tên app, không tràn ngang
  for (const path of ["/", "/rieuphen", "/plan", "/split", "/chat", "/notifications"]) {
    await page.goto(base + path);
    await headset.waitFor();
    const { wide, clash } = await page.evaluate(() => {
      const bar = document.querySelector("header > div").getBoundingClientRect(), name = document.querySelector("header > a")?.getBoundingClientRect();
      return { wide: document.documentElement.scrollWidth > innerWidth || bar.right > innerWidth, clash: !!name && name.right > bar.left };
    });
    assert.ok(!wide && !clash, `thanh công cụ bị tràn hoặc đè tên app ở ${path}`);
    if (path !== "/chat") await shot(`thanh${path.replace("/", "-")}`);
  }

  // Mở giữa lúc đang gõ dở thì không mất gì
  await page.goto(`${base}/plan`);
  await open.click();
  await sheet.waitFor();
  await page.waitForTimeout(400);
  await shot("1-mo");
  await sheet.getByRole("button", { name: "Gửi" }).click();
  await sheet.getByText("Viết một câu cho biết bị gì đã nha").waitFor();
  await sheet.getByLabel("Bị gì vậy?").fill("[thử] bấm gửi thì đứng");
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  assert.equal(new URL(page.url()).pathname, "/bug");
  await open.click();
  assert.equal(await sheet.getByLabel("Bị gì vậy?").inputValue(), "[thử] bấm gửi thì đứng", "đóng tấm thì chữ đã gõ phải còn");

  // Ảnh to được nén trên máy
  const big = await page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 1200; c.height = 2600;
    const x = c.getContext("2d");
    for (let i = 0; i < 9000; i++) { x.fillStyle = `hsl(${(i * 47) % 360} 80% 50%)`; x.fillRect((i * 97) % 1200, (i * 61) % 2600, 30, 30); }
    return c.toDataURL("image/png").split(",")[1];
  });
  await sheet.getByLabel("Thêm ảnh chụp màn hình").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from(big, "base64") });
  await sheet.getByRole("img", { name: "Ảnh sẽ gửi 1" }).waitFor();
  for (const n of [2, 3]) {
    await sheet.getByLabel("Thêm ảnh chụp màn hình").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from(big, "base64") });
    await sheet.getByRole("img", { name: `Ảnh sẽ gửi ${n}` }).waitFor();
  }
  assert.equal(await sheet.getByLabel("Thêm ảnh chụp màn hình").count(), 0, "đủ 3 ảnh thì hết nút thêm");
  await sheet.getByText("Gửi kèm những gì?").click();
  await sheet.getByText("Không gửi tên").waitFor();
  assert.ok(await sheet.evaluate((el) => el.getBoundingClientRect().top >= 0 && el.scrollWidth <= el.clientWidth), "tấm báo lỗi phải nằm gọn trong màn hình");
  await shot("2-du");
  await sheet.getByRole("button", { name: "Gửi" }).click();
  await sheet.getByText("Cảm ơn nha").waitFor({ timeout: 20_000 });
  await page.waitForTimeout(300);
  await shot("3-xong");
  await sheet.getByRole("button", { name: "Đóng" }).click();
  await sheet.waitFor({ state: "detached" });
  const ticket = page.getByRole("list", { name: "Yêu cầu đã gửi" }).getByRole("listitem");
  await ticket.getByText("Đã nhận").waitFor();
  await ticket.getByText("[thử] bấm gửi thì đứng").waitFor();
  await shot("3-danh-sach");
  await open.click();
  assert.equal(await sheet.getByLabel("Bị gì vậy?").inputValue(), "", "gửi xong thì ô phải trống");

  const [report] = sent;
  assert.equal(report.photos.length, 3);
  assert.ok(report.photos.every((p) => Buffer.from(p, "base64").length <= 300 * 1024));
  assert.ok(!JSON.stringify(report).includes("Bí Mật"), "không được gửi kèm tên");
  assert.match(report.device, /^(Android|iOS) [\d.]+, \w+ \d+$/);
  assert.match(report.version, /^[0-9a-f]{7,}$/);
  assert.equal(report.screen, "/plan");
  assert.equal(report.steps.length > 0, !live);
  if (!live) assert.ok(report.steps.some(([, code]) => code === "t:bao-loi"));

  // Theme Giáng sinh và lỗi mạng
  await page.evaluate(() => { document.documentElement.dataset.theme = "noel"; });
  await page.waitForTimeout(300);
  await shot("4-noel");
  await sheet.getByLabel("Bị gì vậy?").fill("[thử] mất mạng");
  await context.setOffline(true);
  await sheet.getByRole("button", { name: "Gửi" }).click();
  await sheet.getByText("Không kết nối được").waitFor();
  assert.equal(await sheet.getByLabel("Bị gì vậy?").inputValue(), "[thử] mất mạng", "gửi hỏng thì chữ phải còn");
  await context.setOffline(false);

  // Lần đầu vào trang Thông báo có lớp hướng dẫn, chạm đâu cũng tắt và không hiện lại
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
    Object.defineProperty(window, "Notification", { configurable: true, value: { permission: "default" } });
  });
  await page.goto(`${base}/notifications`);
  const intro = page.getByRole("button", { name: "Đã hiểu cách bật thông báo" });
  await intro.waitFor();
  await page.waitForTimeout(300);
  await shot("5-huong-dan");
  await page.mouse.click(20, 600);
  await intro.waitFor({ state: "detached" });
  await page.reload();
  await page.getByRole("heading", { name: "Thông báo" }).waitFor();
  await page.waitForTimeout(500);
  assert.equal(await intro.count(), 0, "chỉ hiện một lần");

  assert.deepEqual(errors, []);
  console.log("đạt" + (live ? " (link thật)" : ""));
} finally { await browser.close(); }
