// Kiểm tra app Chia tiền trên trình duyệt thật (cần Google Chrome và app đang chạy).
// node features/split/test/e2e.mjs [địa chỉ app] [thư mục lưu ảnh chụp] [iphone|small]
import assert from "node:assert/strict";
import jsQR from "jsqr";
import { chromium, devices, webkit } from "playwright-core";
import { settle } from "../../../core/test/settle.mjs";
const base = process.argv[2] ?? "http://localhost:8787";
const shots = process.argv[3];
const mode = process.argv[4] ?? "android";
const browser = mode === "iphone" ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
const device = mode === "iphone" ? devices["iPhone 13"] : { ...devices["Pixel 5"], ...(mode === "small" && { viewport: { width: 320, height: 568 } }) };
const errors = [];
const ACCOUNT = "0987001234567", ACCOUNT2 = "19035556667778";
const traffic = []; // mọi thứ từng gửi đi: địa chỉ, tiêu đề, nội dung

async function phone(theme) {
  const context = await browser.newContext({ ...device, locale: "vi-VN" });
  await context.addInitScript(() => {
    window.sent = []; window.buzz = 0;
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => void window.sent.push(text) } });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data) => void window.sent.push(data.files ? { file: data.files[0].name, text: data.text } : data) });
    Object.defineProperty(navigator, "vibrate", { configurable: true, value: () => { window.buzz++; return true; } });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("Failed to load resource") && errors.push(m.text()));
  context.on("request", (r) => { if (!r.url().startsWith("blob:") && !r.url().startsWith("data:")) traffic.push([r.method(), r.url(), JSON.stringify(r.headers()), r.postData() ?? ""].join(" ")); });
  await page.goto(`${base}/?theme=${theme}`);
  await page.getByLabel("Hôm nay bạn là").waitFor();
  return page;
}
/** Không tràn ngang, vùng chạm từ 44px, ô nhập từ 16px. */
async function check(page, where) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 0, `${where}: tràn ngang ${overflow}px`);
  const bad = await page.evaluate(() => [
    ...[...document.querySelectorAll("button, a, summary, select, input")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width && (r.height < 43.5 || r.right > innerWidth + 0.5 || r.left < -0.5) && !el.matches(".sr-only, [aria-hidden=true]");
    }),
    ...[...document.querySelectorAll("input, select, textarea")].filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16),
  ].map((el) => el.outerHTML.slice(0, 120)));
  assert.deepEqual(bad, [], `${where}: vùng chạm hoặc chữ quá nhỏ`);
}
/** Chữ phải đủ tương phản với nền (4.5:1). */
async function contrast(page, where) {
  const bad = await page.evaluate(() => {
    const rgb = (c) => { const x = document.createElement("canvas").getContext("2d"); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data; };
    const lum = (c) => [0, 1, 2].map((i) => { const v = c[i] / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    return [...document.querySelectorAll("main *, header *, footer *")].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && el.offsetParent && !el.closest(":disabled")).map((el) => {
      let box = el; while (box && !rgb(getComputedStyle(box).backgroundColor)[3]) box = box.parentElement;
      const [a, b] = [lum(rgb(getComputedStyle(el).color)), lum(rgb(getComputedStyle(box ?? document.body).backgroundColor))].sort((x, y) => y - x);
      return [((a + 0.05) / (b + 0.05)).toFixed(2), el.textContent.slice(0, 30)];
    }).filter(([r]) => r < 4.5);
  });
  assert.deepEqual(bad, [], `${where}: chữ khó đọc`);
}
/** Soi một màn ở cả hai theme, rồi trả lại theme cũ. */
async function look(page, name) {
  await page.waitForTimeout(450); // chờ hiệu ứng chuyển màn
  const was = await page.evaluate(() => document.documentElement.dataset.theme);
  for (const theme of ["thuong", "noel"]) {
    await page.getByRole("switch", { name: "Giáng sinh" }).evaluate((el, on) => { if ((el.getAttribute("aria-checked") === "true") !== on) el.click(); }, theme === "noel");
    await page.waitForTimeout(400);
    await settle(page);
    await check(page, `${name}, ${theme}`);
    await contrast(page, `${name}, ${theme}`);
    if (shots) await page.screenshot({ path: `${shots}/${name}-${theme}.png`, fullPage: true });
  }
  if (was !== "noel") await page.getByRole("switch", { name: "Giáng sinh" }).evaluate((el) => el.click());
}
async function swipeBack(page) {
  await page.waitForTimeout(400);
  await page.evaluate(async () => {
    const y = innerHeight / 2, target = document.elementFromPoint(60, y);
    const fire = (type, x) => target.dispatchEvent(Object.defineProperty(new Event(type, { bubbles: true, cancelable: true }), "touches", { value: type === "touchend" ? [] : [{ clientX: x, clientY: y }] }));
    fire("touchstart", 60);
    for (let i = 1; i <= 5; i++) { await new Promise((r) => setTimeout(r, 16)); fire("touchmove", 60 + 40 * i); }
    fire("touchend");
  });
  await page.waitForTimeout(700);
}
const button = (page, name, exact = true) => page.getByRole("button", { name, exact });
const heading = (page, name) => page.getByRole("heading", { name, exact: true });
/** Quét mã QR trong ảnh đang hiện trên trang. */
async function scan(page) {
  const image = page.getByRole("img", { name: /^Mã QR/ });
  await image.waitFor();
  const { data, width, height } = await image.evaluate(async (img) => {
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: img.naturalWidth, height: img.naturalHeight }), g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    return { data: Array.from(g.getImageData(0, 0, c.width, c.height).data), width: c.width, height: c.height };
  });
  return jsQR(new Uint8ClampedArray(data), width, height)?.data;
}
async function addExpense(page, { amount, label, payer, without = [] }) {
  await button(page, "Thêm khoản").click();
  await heading(page, "Khoản mới").waitFor();
  await page.getByLabel("Bao nhiêu tiền").fill(amount);
  if (label) await page.getByLabel("Tiền gì").fill(label);
  if (payer) await page.getByRole("group", { name: "Ai trả" }).getByRole("button", { name: payer }).click();
  for (const name of without) await page.getByRole("group", { name: "Chia cho ai" }).getByRole("button", { name }).click();
  await button(page, /^Lưu /, false).click();
  await heading(page, "Khoản chi").waitFor();
}

try {
  // ----- Người tạo -----
  const owner = await phone("thuong");
  await owner.getByLabel("Hôm nay bạn là").fill("Bống");
  await button(owner, "Chia tiền").click();
  await heading(owner, "Hôm nay đi đâu về?").waitFor();
  await button(owner, "Bỏ Bống").waitFor(); // tên mình có sẵn
  await button(owner, "Tạo nhóm").click();
  await owner.getByText("Tên cuộc vui đang để trống").waitFor();
  await owner.getByLabel("Tên cuộc vui").fill("Lẩu cua <b>thứ Bảy</b>");
  await button(owner, "Tạo nhóm").click();
  await owner.getByText("Phải có từ 2 người").waitFor();
  await owner.getByLabel("Có những ai?").fill("Tí, tí");
  await button(owner, "Thêm").click();
  await owner.getByText("Có hai người tên tí").waitFor();
  await owner.getByLabel("Có những ai?").fill("Tí, Na, Đẹp trai hài hước tên Huy");
  await button(owner, "Thêm").click();
  await button(owner, "Bỏ Đẹp trai hài hước tên Huy").waitFor();
  await look(owner, "1-tao");
  await owner.reload(); // lỡ tải lại thì chữ đang gõ vẫn còn
  await button(owner, "Bỏ Na").waitFor();
  await owner.getByLabel("Có những ai?").fill("Mai"); // đang gõ dở mà bấm tạo thì vẫn tính
  await button(owner, "Tạo nhóm").click();
  await heading(owner, "Lẩu cua <b>thứ Bảy</b>").waitFor();
  await owner.getByText("5 người").waitFor();
  await look(owner, "2-nhom-trong");

  // Khoản đầu: gõ 150, thấy rõ 150.000 trước khi lưu, nút nhanh cộng thêm
  await button(owner, "Thêm khoản").click();
  await heading(owner, "Khoản mới").waitFor();
  await button(owner, "Lưu khoản").click();
  await owner.getByText("Chưa nhập số tiền").waitFor();
  const amount = owner.getByLabel("Bao nhiêu tiền");
  await amount.fill("150");
  await owner.getByText(/^Là 150\.000.đ$/).waitFor();
  await button(owner, "+50k").click();
  await button(owner, "+100k").click();
  await button(owner, "+10k").click();
  assert.equal(await amount.inputValue(), "310.000");
  await owner.getByText(/^Mỗi người 62\.000.đ$/).waitFor();
  await owner.getByLabel("Tiền gì").fill("Lẩu");
  await amount.fill("1000000");
  await amount.blur();
  assert.equal(await amount.inputValue(), "1.000.000");
  await look(owner, "3-khoan");
  const buzz = await owner.evaluate(() => window.buzz);
  await button(owner, /^Lưu 1\.000\.000/, false).click();
  await owner.getByText("Bống trả, chia cả nhóm").waitFor();
  assert.ok(await owner.evaluate(() => window.buzz) > buzz, "chạm phải rung");
  await addExpense(owner, { amount: "200", label: "Trà sữa", payer: "Tí", without: ["Mai", "Bống"] });
  await owner.getByText("Tí trả, chia 3 người").waitFor();
  await addExpense(owner, { amount: "99", payer: "Na" });
  await owner.getByText("Khoản 3").waitFor(); // không đặt tên cũng được

  // Sửa rồi xóa
  await owner.getByRole("button", { name: /^Khoản 3/ }).click();
  await heading(owner, "Sửa khoản").waitFor();
  assert.equal(await amount.inputValue(), "99.000");
  await swipeBack(owner); // vuốt là về nhóm, không lưu
  await heading(owner, "Khoản chi").waitFor();
  await owner.getByRole("button", { name: /^Khoản 3/ }).click();
  await button(owner, "Xóa khoản này").click();
  await button(owner, "Bấm lần nữa là xóa").click();
  await owner.getByText("Khoản 3").waitFor({ state: "detached" });
  await owner.getByText(/hết 1\.200\.000.đ/).waitFor();

  // Bống trả 1 triệu cho 5 người, Tí trả 200k cho 3 người: Tí nợ 66.667, Na và Huy nợ 266.667 và 266.666, Mai nợ 200.000
  const row = (page, name) => page.locator("li", { hasText: `${name} chuyển Bống` });
  for (const [name, money] of [["Tí", "66.667"], ["Na", "266.667"], ["Huy", "266.666"], ["Mai", "200.000"]]) await row(owner, name).getByText(money).waitFor();

  // Để lại số tài khoản
  await button(owner, "Để lại số tài khoản").click();
  await heading(owner, "Tiền về đâu?").waitFor();
  await owner.getByText("ai có link đều thấy").waitFor();
  await button(owner, "Lưu số tài khoản").click();
  await owner.getByRole("alert").getByText("Chưa chọn ngân hàng").waitFor();
  await owner.getByLabel("Ngân hàng").selectOption({ label: "Vietcombank" });
  await owner.getByLabel("Số tài khoản", { exact: true }).fill("12");
  await button(owner, "Lưu số tài khoản").click();
  await owner.getByText("6 tới 19").waitFor();
  await owner.getByLabel("Số tài khoản", { exact: true }).fill("0987 0012 34567");
  await look(owner, "4-so-tai-khoan");
  await button(owner, "Lưu số tài khoản").click();
  await owner.getByText(`Vietcombank ${ACCOUNT}`).waitFor();
  await look(owner, "5-nguoi-tao");

  // Đưa bạn quét tận tay
  await button(owner, "Đưa QR cho quét tại chỗ").click();
  await heading(owner, "Ai quét đây?").waitFor();
  assert.equal(await owner.evaluate(() => scrollY), 0, "màn mới phải mở từ đầu");
  await button(owner, "Mai").click();
  await owner.getByRole("img", { name: /^Mã QR chuyển 200\.000/ }).waitFor();
  const qr = await scan(owner);
  assert.match(qr, new RegExp(`000697043601${ACCOUNT.length}${ACCOUNT}0208QRIBFTTA53037045406200000`), qr);
  assert.match(qr, /5802VN62\d\d08\d\dMai tra tien6304[0-9A-F]{4}$/);
  await look(owner, "6-qr");
  await swipeBack(owner);
  await heading(owner, "Khoản chi").waitFor();

  // Gửi link: đúng một cái link, có số tài khoản sau dấu #, không có mã quản lý
  const { token, id } = await owner.evaluate(() => JSON.parse(localStorage["split:groups"])[0]);
  assert.match(token, /^[a-z0-9]{32}$/);
  await button(owner, "Gửi link vào nhóm").click();
  await button(owner, "Nhắc khéo").click();
  const sent = await owner.evaluate(() => window.sent);
  const link = sent[0].url;
  assert.deepEqual(sent, [{ url: link }, { url: link }], "chỉ gửi đúng cái link");
  assert.match(link, new RegExp(`^https?://[^/]+/split/${id}#tk=[a-z0-9]{4}-970436-${ACCOUNT}$`));
  assert.ok(!link.includes(token), "link chia sẻ không được có mã quản lý");
  assert.equal(await owner.evaluate(() => location.href), link, "thanh địa chỉ cũng là link gửi được");

  // Bot xem link: thẻ xem trước đúng, tên được mã hóa an toàn
  const html = await (await fetch(link)).text();
  assert.match(html, /og:title" content="Lẩu cua (&lt;|<)b(&gt;|>)thứ Bảy[^"]*: ai nợ ai\?"/);
  assert.ok(!/<title>[^<]*<b>/.test(html), "tên chưa được mã hóa trong <title>");
  assert.match(html, /og:image" content="https?:\/\/[^"]+\/og\/custom\.png"/);
  assert.match(html, /noindex/);
  assert.equal((await fetch(`${base}/split/khongcodau`)).status, 404);

  // ----- Người mở link -----
  const mai = await phone("noel");
  await mai.goto(link);
  await heading(mai, "Bạn là ai trong đám này?").waitFor();
  await look(mai, "7-chon-ten");
  assert.equal(await button(mai, "Thêm khoản").count(), 0, "người xem không có nút sửa");
  await button(mai, "Mai").click();
  await mai.getByText("Bạn cần chuyển cho Bống").waitFor();
  assert.equal(await scan(mai), qr, "mã QR của Mai phải giống mã Bống đưa");
  await button(mai, "Chép số tài khoản").click();
  await mai.getByText("Đã chép số tài khoản").waitFor();
  await button(mai, "Lưu ảnh QR").click();
  assert.deepEqual(await mai.evaluate(() => window.sent), [ACCOUNT, { file: "chuyen-tien.png", text: "" }]);
  await look(mai, "8-can-chuyen");
  await button(mai, "Chuyển rồi").click();
  await mai.getByText(/Đã báo chuyển 200\.000/).waitFor();
  await look(mai, "9-chuyen-roi");
  const bell = await owner.context().newPage(); // người tạo có tin trong chuông
  await bell.goto(`${base}/notifications`);
  await bell.getByText(/Mai báo đã chuyển 200\.000/).waitFor();
  await bell.close();
  await mai.reload(); // máy nhớ mình là ai
  await mai.getByText(/Đã báo chuyển 200\.000/).waitFor();
  assert.equal(await mai.getByRole("button", { name: /chuyển Bống/ }).count(), 0, "người xem không bỏ dấu được");
  const cheat = await fetch(`${base}/api/split/groups/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version: 1, title: "Hack", members: [], expenses: [] }) });
  assert.equal(cheat.status, 404, "không có mã quản lý thì không sửa được");

  // Người tạo thấy ngay, bỏ dấu, rồi tự đánh dấu cho người đưa tiền mặt
  await owner.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const maiRow = button(owner, "Mai chuyển Bống: Chuyển rồi");
  await maiRow.click();
  await button(owner, "Mai chuyển Bống: Chưa chuyển").click();
  await maiRow.waitFor();

  // Tí để lại số riêng: link mới có đủ hai người, không mất số của Bống
  await addExpense(owner, { amount: "500", label: "Karaoke", payer: "Tí" });
  await heading(owner, "Ai chuyển ai").waitFor();
  const ti = await phone("thuong");
  await ti.goto(link);
  await button(ti, "Tí").click();
  await ti.getByText("Bạn còn được nhận").waitFor();
  await button(ti, "Để lại số tài khoản").click();
  await ti.getByLabel("Ngân hàng").selectOption({ label: "Techcombank" });
  await ti.getByLabel("Số tài khoản", { exact: true }).fill(ACCOUNT2);
  await button(ti, "Lưu số tài khoản").click();
  await ti.getByText("Gửi lại link mới").waitFor();
  await button(ti, "Gửi link vào nhóm").click();
  await button(ti, "Nhắc khéo").waitFor();
  const link2 = await ti.evaluate(() => window.sent[0].url);
  assert.ok(link2.includes(ACCOUNT) && link2.includes(ACCOUNT2), "link mới phải có cả hai số");
  await ti.reload();
  await ti.getByText(`Techcombank ${ACCOUNT2}`).waitFor();
  await look(ti, "10-duoc-nhan");

  // Phiếu tổng kết
  await button(owner, "Xem phiếu tổng kết").click();
  const ticket = owner.getByRole("img", { name: /Đại gia của đêm: Bống.*Ăn ké: Na, nợ 366\.667/ });
  await ticket.waitFor();
  await look(owner, "11-phieu");
  await button(owner, "Khoe phiếu").click();
  assert.deepEqual(await owner.evaluate(() => window.sent.at(-1)), { file: "phieu-chia-tien.png", text: "" });
  if (shots) {
    const data = await ticket.evaluate(async (img) => (await new Promise(async (done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(await (await fetch(img.src)).blob()); })));
    (await import("node:fs")).writeFileSync(`${shots}/12-phieu-goc.png`, Buffer.from(data.split(",")[1], "base64"));
  }
  await swipeBack(owner);

  // Trả hết thì sạch nợ
  for (;;) {
    const left = owner.getByRole("button", { name: /: Chưa chuyển$/ });
    const n = await left.count();
    if (!n) break;
    await left.first().click();
    await owner.waitForFunction((n) => [...document.querySelectorAll("button[aria-pressed=false]")].length < n, n);
  }
  await owner.getByText("Sạch nợ!").waitFor();
  await look(owner, "13-sach-no");

  // Sửa nhóm, thêm người
  await owner.getByText("Tùy chọn khác").click();
  await button(owner, "Sửa tên, thêm người").click();
  await owner.getByLabel("Có những ai?").fill("Sóc");
  await button(owner, "Lưu nhóm").click();
  await owner.getByText("6 người").waitFor();

  // Link sửa mở trên máy khác: sửa được, và mã quản lý biến mất khỏi thanh địa chỉ
  await owner.getByText("Tùy chọn khác").click().catch(() => {});
  if (!(await button(owner, "Chép link sửa").isVisible())) await owner.getByText("Tùy chọn khác").click();
  await look(owner, "14-tuy-chon");
  await button(owner, "Chép link sửa").click();
  const editLink = await owner.evaluate(() => window.sent.at(-1));
  assert.equal(editLink, `${base}/split/${id}#sua=${token}`);
  const laptop = await phone("thuong");
  await laptop.goto(editLink);
  await button(laptop, "Thêm khoản").waitFor();
  await laptop.waitForFunction((t) => !location.href.includes(t), token);
  await laptop.evaluate(() => { window.old = true; });
  await laptop.goto(link2); // chỉ khác phần sau #; máy này biết thêm số tài khoản mà không mất quyền sửa
  await laptop.waitForFunction(() => !window.old && history.state?.screen === "");
  await button(laptop, "Thêm khoản").waitFor();
  await button(laptop, "Gửi link vào nhóm").or(button(laptop, "Nhắc khéo")).click();
  const link3 = (await laptop.evaluate(() => window.sent.at(-1))).url;
  assert.ok(link3.includes(ACCOUNT2) && !link3.includes(token));

  // Hai máy cùng sửa: máy lưu sau được báo, không ghi đè khoản của máy kia
  await owner.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await owner.getByRole("button", { name: /^Karaoke/ }).click();
  await heading(owner, "Sửa khoản").waitFor();
  await addExpense(laptop, { amount: "20", label: "Gửi xe" });
  await owner.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await button(owner, "Xóa khoản này").click();
  await button(owner, "Bấm lần nữa là xóa").click();
  await owner.getByText("Nhóm vừa được sửa").waitFor();
  await owner.getByText("Gửi xe").waitFor();
  await owner.getByText("Karaoke").waitFor();

  // Danh sách nhóm ở màn đầu, rồi xóa nhóm
  await laptop.goto(`${base}/split`);
  await laptop.getByRole("link", { name: /^Lẩu cua/ }).click();
  await laptop.getByText("Tùy chọn khác").click();
  await button(laptop, "Xóa nhóm").click();
  await button(laptop, "Xóa luôn").click();
  await heading(laptop, "Hôm nay đi đâu về?").waitFor();
  assert.equal(await laptop.getByRole("link", { name: /^Lẩu cua/ }).count(), 0);
  await mai.goto(`${base}/`);
  await mai.goto(link);
  await mai.getByText("Không tìm thấy nhóm này").waitFor();
  await look(mai, "15-het-han");

  // ----- Riêng tư -----
  assert.ok(traffic.length > 40 && traffic.some((t) => t.startsWith("PUT")), "phải có nghe được đường truyền");
  const leaks = traffic.filter((t) => [ACCOUNT, ACCOUNT2, "0987 0012 34567", "970436", "970407", "#tk", "%23tk"].some((secret) => t.includes(secret)));
  assert.deepEqual(leaks, [], "số tài khoản không được rời khỏi máy");
  const outside = traffic.map((t) => new URL(t.split(" ")[1]).origin).filter((o) => o !== new URL(base).origin);
  assert.deepEqual(outside, [], "không được gọi dịch vụ bên ngoài");
  assert.ok(!traffic.some((t) => t.split(" ")[1].includes(token)), "mã quản lý không được nằm trong địa chỉ");

  assert.deepEqual(errors, []);
  console.log(`E2E chia tiền đạt (${mode}), đã soi ${traffic.length} yêu cầu mạng`);
} catch (err) {
  if (shots) for (const [i, page] of browser.contexts().flatMap((c) => c.pages()).entries()) await page.screenshot({ path: `${shots}/truot-${i}.png`, fullPage: true }).catch(() => {});
  throw err;
} finally {
  await browser.close();
}
