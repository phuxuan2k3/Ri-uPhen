// Kiểm tra toàn bộ luồng trên trình duyệt thật (cần Google Chrome và app đang chạy).
// node test/e2e.mjs [địa chỉ app] [thư mục lưu ảnh chụp] [iphone|small]
// "iphone" dùng WebKit (nhân Safari), cần cài trước: npx playwright-core install webkit
import assert from "node:assert/strict";
import { chromium, devices, webkit } from "playwright-core";
import { settle } from "../../../core/test/settle.mjs";
const base = process.argv[2] ?? "http://localhost:8787";
const shots = process.argv[3];
const mode = process.argv[4] ?? "android";
const browser = mode === "iphone" ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
const device = mode === "iphone" ? devices["iPhone 13"] : { ...devices["Pixel 5"], ...(mode === "small" && { viewport: { width: 320, height: 568 } }) };
const errors = [];
async function phone() {
  const context = await browser.newContext({ ...device, locale: "vi-VN" });
  await context.addInitScript(() => { try { localStorage.setItem("insight:off", "test"); } catch { /* trang trống */ } }); // bài thử không tính vào số liệu
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("Failed to load resource") && errors.push(m.text()));
  return page;
}
async function shot(page, name, fullPage = false) {
  await settle(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 0, `${name}: tràn ngang ${overflow}px`);
  // Mọi thứ bấm được phải cao ít nhất 44px, ô nhập phải từ 16px để iPhone không tự phóng to
  const bad = await page.evaluate(() => [
    ...[...document.querySelectorAll("button, a, summary, label:has(input)")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width && r.height < 43.5 && !el.matches(".sr-only, [aria-hidden=true]");
    }),
    ...[...document.querySelectorAll("input:not([type=radio]), textarea")].filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16),
  ].map((el) => el.outerHTML.slice(0, 90)));
  assert.deepEqual(bad, [], `${name}: vùng chạm hoặc chữ quá nhỏ`);
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage });
}
/** Vuốt ngang giữa màn hình: số dương là sang phải (về trước), số âm là kéo thẻ sang câu sau. */
async function swipe(page, distance = 200, dy = 0, from = 60) {
  await page.waitForTimeout(400);
  await page.evaluate(async ({ distance, dy, from }) => {
    const x0 = distance < 0 ? innerWidth - 40 : from, y0 = innerHeight / 2, target = document.elementFromPoint(x0, y0);
    const fire = (type, x, y) => {
      const touches = type === "touchend" ? [] : [{ clientX: x, clientY: y }];
      target.dispatchEvent(Object.defineProperty(new Event(type, { bubbles: true, cancelable: true }), "touches", { value: touches }));
    };
    fire("touchstart", x0, y0);
    for (let i = 1; i <= 5; i++) { await new Promise((r) => setTimeout(r, 16)); fire("touchmove", x0 + (distance * i) / 5, y0 + (dy * i) / 5); }
    fire("touchend");
  }, { distance, dy, from });
  await page.waitForTimeout(500);
  assert.equal(await page.locator("main").evaluate((el) => el.style.transform), "", "vuốt xong trang phải nằm đúng chỗ");
  assert.ok(await page.evaluate(() => !document.querySelector("[data-card]")?.style.transform), "vuốt xong thẻ phải nằm đúng chỗ");
}
/** Ảnh to và nhiễu, khó nén, giống ảnh chụp thật. */
const bigPhoto = async (page) => ({ name: "anh.png", mimeType: "image/png", buffer: Buffer.from(await page.evaluate(() => {
  const c = Object.assign(document.createElement("canvas"), { width: 1600, height: 1200 }), g = c.getContext("2d");
  const px = g.createImageData(1600, 1200);
  for (let i = 0; i < px.data.length; i += 4) {
    const x = (i / 4) % 1600, y = i / 6400, n = Math.random() * 36;
    px.data.set([90 + x / 14 + n, 130 + y / 16 + n, 210 - x / 20 + n, 255], i);
  }
  g.putImageData(px, 0, 0);
  g.fillStyle = "#ffd9b0"; g.beginPath(); g.arc(800, 520, 330, 0, 5); g.fill();
  g.fillStyle = "#222"; for (const x of [690, 910]) { g.beginPath(); g.arc(x, 460, 34, 0, 5); g.fill(); }
  return c.toDataURL("image/png").split(",")[1];
}), "base64") })
const name0 = (page) => page.getByLabel("Hôm nay bạn là");
/** Chữ phải đủ tương phản với nền (4.5:1) ở mọi theme. */
async function contrast(page, where) {
  await settle(page);
  const bad = await page.evaluate(() => {
    const rgb = (c) => { const x = document.createElement("canvas").getContext("2d"); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data; };
    const lum = (c) => [0, 1, 2].map((i) => { const v = c[i] / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    return [...document.querySelectorAll("main *, header *, footer *")].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && el.offsetParent).map((el) => {
      let box = el; while (box && !rgb(getComputedStyle(box).backgroundColor)[3]) box = box.parentElement;
      const [a, b] = [lum(rgb(getComputedStyle(el).color)), lum(rgb(getComputedStyle(box ?? document.body).backgroundColor))].sort((x, y) => y - x);
      return [((a + 0.05) / (b + 0.05)).toFixed(2), el.textContent.slice(0, 30)];
    }).filter(([r]) => r < 4.5);
  });
  assert.deepEqual(bad, [], `${where}: chữ khó đọc`);
}
const button = (page, name, exact = false) => page.getByRole("button", { name, exact });

try {
  // Người tạo: chọn bộ Tết, sửa, xóa, hoàn tác, thêm câu
  const owner = await phone();
  await owner.goto(`${base}/?theme=noel`);
  await name0(owner).waitFor();
  assert.equal(await owner.locator("main").evaluate((el) => getComputedStyle(el).opacity), "1", "trang đầu phải hiện ngay");
  assert.equal(await owner.locator(".flake").count(), 22);
  await shot(owner, "0-noel");
  await contrast(owner, "noel");
  await button(owner, /Mở Rieuphen/).click();
  await owner.waitForTimeout(500);
  await shot(owner, "1-noel");
  await contrast(owner, "noel, trong app");
  await owner.evaluate(() => { document.querySelector("main").style.minHeight = "200vh"; window.scrollTo(0, 400); });
  await owner.waitForTimeout(100);
  assert.ok(await owner.getByRole("switch", { name: "Giáng sinh" }).evaluate((el) => scrollY > 300 && el.getBoundingClientRect().top >= 0), "thanh điều chỉnh phải ghim khi cuộn");
  // Nút bật tắt: đổi ngay, không cần tải lại, và được nhớ
  await owner.goto(base);
  const noel = owner.getByRole("switch", { name: "Giáng sinh" });
  assert.equal(await noel.getAttribute("aria-checked"), "true");
  await noel.click();
  assert.equal(await owner.locator(".flake").count(), 0);
  await owner.reload();
  assert.equal(await noel.getAttribute("aria-checked"), "false", "lựa chọn phải được nhớ");
  await noel.click();
  assert.equal(await owner.locator(".flake").count(), 22);
  await noel.click();
  await owner.waitForTimeout(800);
  const tree = () => noel.evaluate((el) => [new DOMMatrix(getComputedStyle(el.querySelector(".tree-body")).transform).a, parseFloat(getComputedStyle(el.querySelector(".tree-slash")).strokeDashoffset)].map((n) => Math.round(n * 10) / 10));
  assert.deepEqual(await tree(), [-1, 0], "tắt thì cây lộn ngược và bị gạch");
  await shot(owner, "0-tree-off");
  await noel.click();
  await owner.waitForTimeout(800);
  assert.deepEqual(await tree(), [1, 1.4], "bật thì cây đứng thẳng, hết gạch");
  await noel.click();
  await owner.waitForTimeout(350);
  assert.ok(await noel.evaluate((el) => {
    const a = el.getBoundingClientRect(), b = document.querySelector("label[for=name]").getBoundingClientRect();
    const text = document.createRange(); text.selectNodeContents(document.querySelector("label[for=name]"));
    return a.bottom <= innerHeight && a.right <= innerWidth && text.getBoundingClientRect().right <= a.left && b.top >= 0;
  }), "nút Giáng sinh phải thấy ngay và không đè chữ");
  await owner.evaluate(() => localStorage.removeItem("name")); // như người mới: chưa chọn tên
  await owner.reload();
  const name = owner.getByLabel("Hôm nay bạn là");
  const suggested = await name.inputValue();
  assert.ok(suggested.length > 3, "phải có sẵn tên gợi ý");
  await owner.waitForTimeout(400);
  await shot(owner, "0-landing");
  await contrast(owner, "thường");
  assert.ok(await button(owner, /Mở Rieuphen/).evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight), "nút mở app phải thấy ngay không cần cuộn");
  const seen = [suggested];
  for (let i = 0; i < 5; i++) { await button(owner, "Tên khác").click(); seen.push(await name.inputValue()); }
  await owner.reload(); // tải lại vẫn đi tiếp lượt cũ
  seen.push(await name.inputValue());
  assert.equal(new Set(seen).size, 7, `tên bị lặp sớm: ${seen}`);
  for (const long of ["Đẹp trai hài hước tên Huy", "Trai ngoan có giấy chứng nhận", "Người tốt nhưng hay đánh rắm"]) {
    await name.fill(long);
    assert.ok(await name.evaluate((el) => el.scrollWidth <= el.clientWidth), `tên bị cắt: ${long}`);
  }
  if (shots) await owner.screenshot({ path: `${shots}/0-long.png` });
  await name.fill("0912 345 678");
  await button(owner, /Mở Rieuphen/).click();
  await owner.getByText("không được chứa số điện thoại").waitFor();
  await name.fill("Bống <b>");
  assert.equal(await owner.getByText("Bạn thân").count(), 0, "bộ câu hỏi không được nằm ở màn hình chính");
  await owner.getByRole("button", { name: /Mới Rieuphen/ }).click();
  await owner.getByText("Bạn đang là Bống <b>").waitFor();
  await owner.waitForTimeout(400);
  await shot(owner, "1-home");
  await contrast(owner, "thường, trong app");
  await owner.getByRole("link", { name: "Về màn hình chính" }).click();
  assert.equal(await name.inputValue(), "Bống <b>", "tên phải được nhớ");
  await button(owner, /Mở Rieuphen/).click();
  // Rê tay từ mục đầu xuống "Người yêu": mục đó phồng lên, rung mỗi lần đổi mục, kéo ra ngoài rồi thả thì không mở
  await owner.waitForTimeout(400);
  const slide = (type, index, dx = 0) => owner.evaluate(({ type, index, dx }) => {
    const items = document.querySelectorAll(".slide-item"), el = items[index];
    const box = el.parentElement.getBoundingClientRect();
    items[0].dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "touch", pointerId: 9, clientX: box.left + 60 + dx, clientY: box.top + el.offsetTop + el.offsetHeight / 2 }));
  }, { type, index, dx });
  await owner.evaluate(() => { window.buzz = 0; Object.defineProperty(navigator, "vibrate", { configurable: true, value: () => { window.buzz++; return true; } }); });
  await slide("pointerdown", 0);
  for (const i of [1, 1, 2]) await slide("pointermove", i);
  await owner.waitForTimeout(350);
  await settle(owner);
  const heights = await owner.evaluate(() => [...document.querySelectorAll(".slide-item")].map((el) => el.getBoundingClientRect().height / el.offsetHeight));
  assert.ok(heights[2] > 1.2 && heights[1] < 1 && heights[3] < 1, `mục đang rê phải to lên: ${heights}`);
  assert.equal(await owner.evaluate(() => window.buzz), 3, "mỗi mục rung đúng một lần");
  await shot(owner, "1-slide");
  await slide("pointermove", 2, 2000);
  await slide("pointerup", 2, 2000);
  await owner.waitForTimeout(300);
  assert.ok(owner.url().endsWith("/rieuphen"), "thả ra ngoài thì không mở");
  const nothingOpened = async (why) => {
    await owner.waitForTimeout(400);
    assert.ok(owner.url().endsWith("/rieuphen"), why);
    assert.equal(await owner.locator('.slide-item[data-pos]').count(), 0, "thả ra thì hết phồng");
  };
  await slide("pointerdown", 0);
  await slide("pointermove", 1);
  await slide("pointerup", 1);
  await owner.evaluate(() => document.querySelectorAll(".slide-item")[1].dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))); // trình duyệt bắn click theo sau
  await nothingOpened("rê rồi thả thì không chọn");
  await slide("pointerdown", 1);
  await owner.waitForTimeout(400);
  await slide("pointerup", 1);
  await nothingOpened("giữ lâu rồi thả thì không chọn");
  await slide("pointerdown", 1); // chạm nhanh mới chọn
  await slide("pointerup", 1);
  await owner.getByText("Câu 1/6").waitFor();
  await owner.getByText("bao giờ cưới").waitFor();
  await owner.getByRole("link", { name: "Rieuphen" }).click();
  await button(owner, /Ngày Tết/i).click();
  const cards = owner.locator("main ol > li");
  // Đi từng câu, chọn xong tự nhảy câu, không cần cuộn
  const at = (n, total = 6) => owner.getByText(`Câu ${n}/${total}`).waitFor();
  const first = (n = 0) => owner.locator("main button[aria-pressed]").nth(n);
  await at(1);
  await owner.waitForTimeout(400);
  assert.equal(await owner.evaluate(() => scrollY), 0, "trang mới phải mở từ đầu");
  await shot(owner, "2-editor-step");
  await contrast(owner, "đang soạn");
  assert.ok(await button(owner, "Trước", true).isDisabled(), "câu đầu không có câu trước");
  assert.ok(await button(owner, "Sau", true).evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight), "nút Sau phải thấy ngay");
  // Sửa ngay tại chỗ. Vuốt về thì ra luôn màn trước, chữ vừa gõ vẫn còn; cuộn dọc hay vuốt nhẹ thì không
  const text = owner.getByLabel("Nội dung câu hỏi");
  await text.fill("Mình ghét rau gì nhất?");
  await swipe(owner, 20);
  await swipe(owner, 60, 200);
  await at(1);
  await swipe(owner); // thẻ đầu kéo phải thì ra danh sách câu, vuốt nữa mới ra màn chọn
  await owner.getByRole("heading", { name: "Xem lại rồi gửi" }).waitFor();
  await swipe(owner);
  await owner.getByRole("heading", { name: "Đố gì đây?" }).waitFor();
  await owner.getByRole("link", { name: "Làm tiếp quiz đang dở" }).click();
  await at(1);
  assert.equal(await text.inputValue(), "Mình ghét rau gì nhất?", "chữ đang sửa phải còn");
  await button(owner, "Sau", true).click();
  await owner.getByText("Chưa chọn đáp án đúng").waitFor();
  await shot(owner, "2-editor-write");
  await first().click();
  await at(2);
  await swipe(owner);
  await at(1);
  await owner.getByLabel("Đáp án 1", { exact: true }).fill("Rau má");
  await first(1).click();
  await owner.waitForTimeout(600);
  await at(1); // đang sửa thì chọn đáp án không tự nhảy
  await first().click(); // đổi lại đáp án A
  await owner.waitForTimeout(400);
  await contrast(owner, "đáp án đang chọn");
  await shot(owner, "2-editor-picked");
  await button(owner, "Sau", true).click();
  await at(2);
  await first().dblclick(); // chạm đúp chỉ được tính một lần
  await owner.waitForTimeout(700);
  await at(3);
  await button(owner, "Trước", true).click();
  await at(2);
  await first().click();
  await at(3);
  await owner.reload(); // bản nháp phải còn nguyên, mở đúng câu đang dở
  for (let i = 3; i <= 6; i++) { await at(i); await owner.waitForTimeout(400); await first().click(); }
  await owner.getByRole("heading", { name: "Xem lại rồi gửi" }).waitFor();
  assert.equal(await cards.count(), 6);
  // Xóa, hoàn tác, xóa lại, thêm câu tự viết
  const openLast = async () => { await cards.nth(5).getByRole("button").click(); await at(6); await button(owner, "Xóa câu").click(); };
  await openLast();
  await button(owner, "Hoàn tác").click();
  await cards.nth(5).waitFor();
  await openLast();
  await owner.waitForTimeout(400);
  assert.equal(await cards.count(), 5);
  // Mở một câu từ danh sách, vuốt một lần là về danh sách
  // Đi vài câu rồi bấm Về danh sách: về thẳng danh sách, không phải câu trước
  await cards.nth(1).getByRole("button").click();
  await at(2, 5);
  await owner.waitForTimeout(400);
  await swipe(owner, -200);
  await at(3, 5);
  await button(owner, "Sau", true).click();
  await at(4, 5);
  await button(owner, "Về danh sách").click();
  await cards.nth(4).waitFor();
  await owner.waitForTimeout(400);
  assert.equal(await cards.count(), 5, "phải đứng ở danh sách");
  await cards.nth(2).getByRole("button").click();
  await at(3, 5);
  await swipe(owner, -200); // kéo thẻ sang trái là qua câu sau
  await at(4, 5);
  await button(owner, "Trước", true).click();
  await at(3, 5);
  await button(owner, "Trước", true).click();
  await at(2, 5);
  await swipe(owner); // kéo thẻ sang phải là về câu trước
  await at(1, 5);
  await swipe(owner, -200);
  await swipe(owner, -200);
  await at(3, 5);
  await swipe(owner, 200, 0, 30); // vuốt từ mép trái thì về thẳng danh sách, không đi ngược từng câu
  await owner.getByRole("heading", { name: "Xem lại rồi gửi" }).waitFor();
  await cards.nth(3).getByRole("button").click();
  await at(4, 5);
  await button(owner, "Sau", true).click();
  await at(5, 5);
  await owner.evaluate(() => history.back()); // vuốt mép của iPhone, nút Back của Android
  await owner.getByRole("heading", { name: "Xem lại rồi gửi" }).waitFor();
  await button(owner, "Thêm câu").click();
  await owner.getByText("Hoặc lấy câu có sẵn").waitFor();
  await owner.getByLabel("Nội dung câu hỏi").fill("Mình sinh tháng mấy?");
  await owner.getByLabel("Đáp án 1", { exact: true }).fill("Tháng 1");
  await owner.getByLabel("Đáp án 2", { exact: true }).fill("Tháng 6");
  await button(owner, "Thêm đáp án").click(); // để trống thì tự bỏ
  const photo = await bigPhoto(owner);
  await owner.getByLabel("Thêm ảnh câu hỏi").setInputFiles(photo);
  const shown = owner.getByAltText("Ảnh của câu hỏi");
  await shown.waitFor();
  const size = await shown.evaluate(async (img) => { await img.decode(); return [(await (await fetch(img.src)).blob()).size, img.naturalWidth]; });
  assert.ok(photo.buffer.length > size[0] && size[0] <= 120 * 1024 && size[1] <= 960, `ảnh phải được nén: ${photo.buffer.length} → ${size}`);
  await owner.getByLabel("Thêm ảnh đáp án 1").setInputFiles(photo);
  await button(owner, "Bỏ ảnh đáp án 1").waitFor();
  await owner.getByLabel("Thêm ảnh đáp án 2").setInputFiles({ name: "hong.jpg", mimeType: "image/jpeg", buffer: Buffer.from("không phải ảnh") });
  await owner.getByText("Ảnh này không mở được").waitFor();
  await owner.getByLabel("Thêm ảnh đáp án 2").setInputFiles(photo);
  await button(owner, "Bỏ ảnh đáp án 2").waitFor();
  await owner.getByLabel("Đáp án 2", { exact: true }).fill(""); // chỉ hình, không chữ
  await shot(owner, "3-photo", true);
  await first().click();
  await button(owner, "Xong", true).click();
  await owner.getByRole("heading", { name: "Xem lại rồi gửi" }).waitFor();
  await owner.waitForTimeout(350);
  await shot(owner, "3-editor-list");
  await button(owner, /Lấy link/).click();
  await owner.getByRole("heading", { name: "Quiz đã sẵn sàng" }).waitFor();
  const link = await owner.getByLabel("Link quiz").inputValue();
  assert.match(link, /^https?:\/\/[^/]+\/q\/[a-z0-9]{8}$/, "phải là link đầy đủ");
  await owner.evaluate(() => {
    window.sent = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => void window.sent.push(text) } });
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data) => void window.sent.push(data) });
  });
  await button(owner, "Copy link", true).click();
  await owner.getByText("Đã copy link.").waitFor();
  await shot(owner, "3-link");
  await button(owner, "Gửi link", true).click();
  assert.deepEqual(await owner.evaluate(() => window.sent), [link, { url: link }], "copy và gửi chỉ có đúng cái link");

  await swipe(owner); // đã lấy link thì vuốt về là ra màn chọn, không quay lại từng câu
  await owner.getByRole("heading", { name: "Đố gì đây?" }).waitFor();
  await owner.goForward();
  await owner.getByRole("heading", { name: "Quiz đã sẵn sàng" }).waitFor();

  // Sửa khi chưa ai chơi
  await owner.getByText("Tùy chọn khác").click();
  await owner.evaluate(() => { window.manageIdx = history.state.idx; });
  await button(owner, "Sửa câu hỏi").click();
  await cards.nth(5).getByRole("button").click();
  await owner.getByLabel("Nội dung câu hỏi").fill("Mình sinh nhật tháng mấy?");
  await button(owner, "Xong", true).click();
  await button(owner, "Lưu thay đổi").click();
  await owner.getByRole("heading", { name: "Quiz đã sẵn sàng" }).waitFor();
  assert.equal(await owner.evaluate(() => history.state.idx), await owner.evaluate(() => window.manageIdx), "lưu xong phải về đúng trang quản lý cũ");

  // Bot xem link: thẻ xem trước đúng và tên được mã hóa an toàn
  const html = await (await fetch(link)).text();
  assert.match(html, /og:title" content="Bạn hiểu Bống (&lt;|<)b(&gt;|>) cỡ nào\?"/);
  assert.ok(!/<title>[^<]*<b>/.test(html), "tên chưa được mã hóa trong <title>");
  assert.match(html, /og:image" content="https?:\/\/[^"]+\/og\/tet\.png"/);
  assert.match(html, /noindex/);
  const og = await fetch(html.match(/og:image" content="([^"]+)"/)[1]);
  assert.equal(og.headers.get("content-type"), "image/png");
  assert.match(await (await fetch(base + "/")).text(), /og:image" content="https?:\/\//);
  assert.equal((await fetch(`${base}/q/khongco2`)).status, 404);

  // Người chơi: trả lời, quay lại một lần, đúng 4/6
  await owner.goto("about:blank"); // rời trang quản lý, vì mở nó là tin được tính đã đọc
  const player = await phone();
  await player.route("**/api/quiz/ai-questions", async (route) => { // trả lời giả, khỏi tốn hạn mức AI
    await new Promise((r) => setTimeout(r, 700));
    await route.fulfill({ json: { questions: [1, 2, 3].map((n) => ({ text: `AI hỏi câu ${n}?`, options: ["Đúng nè", "Sai nè"], correct: 0 })) } });
  });
  await player.goto(link);
  await button(player, "Lấy tên ngẫu nhiên").click();
  assert.ok((await player.getByLabel("Biệt danh của bạn").inputValue()).length > 1, "phải có tên bựa cho người nhận link");
  await player.getByLabel("Biệt danh của bạn").fill("Nguyễn Trần Bảo Ngọc");
  await shot(player, "4-intro");
  await button(player, "Bắt đầu").click();
  await player.getByText("Câu 1/6").waitFor();
  await player.waitForTimeout(350);
  await shot(player, "5-question");
  await contrast(player, "đang chơi");
  const tap = async (locator) => { await player.waitForTimeout(400); await locator.tap(); };
  const option = (n) => player.locator("main button[aria-pressed]").nth(n);
  await player.evaluate(() => { window.buzzes = []; Object.defineProperty(navigator, "vibrate", { configurable: true, value: (p) => { window.buzzes.push(p); return true; } }); });
  await option(1).dblclick(); // chạm đúp chỉ được tính một lần
  await player.waitForTimeout(700);
  await player.getByText("Câu 2/6").waitFor();
  assert.deepEqual(await player.evaluate(() => window.buzzes.at(-1)), 80, "chọn đáp án phải rung mạnh, một nhịp");
  await player.reload(); // lỡ thoát ra vẫn làm tiếp được
  await player.getByText("Câu 2/6").waitFor();
  await swipe(player, -200); // chưa chọn đáp án vẫn kéo qua được
  await player.getByText("Câu 3/6").waitFor();
  await swipe(player);
  await player.getByText("Câu 2/6").waitFor();
  await swipe(player); // kéo phải về câu trước
  await player.getByText("Câu 1/6").waitFor();
  await swipe(player, -200); // đã chọn rồi thì kéo trái qua được
  await player.getByText("Câu 2/6").waitFor();
  await swipe(player);
  await player.getByText("Câu 1/6").waitFor();
  await tap(option(1));
  await player.getByText("Câu 2/6").waitFor();
  await player.waitForTimeout(400);
  await button(player, "Quay lại").click();
  await player.getByText("Câu 1/6").waitFor();
  for (let i = 0; i < 6; i++) {
    await player.getByText(`Câu ${i + 1}/6`).waitFor();
    if (i === 5) {
      await player.waitForFunction(() => [...document.querySelectorAll("[data-card] img")].length === 3 && [...document.images].every((img) => img.complete && img.naturalWidth));
      await player.waitForTimeout(400);
      await contrast(player, "câu có ảnh");
      await shot(player, "5-photo");
    }
    if (i === 1) { // bình luận ngay lúc làm; có link thì không cho qua
      const box = player.getByLabel("Bình luận câu 2");
      await box.fill("xem abc.com");
      await tap(option(1));
      await player.getByText("không được chứa đường link").waitFor();
      await box.fill("Câu này khó vậy");
      await shot(player, "5-comment");
    }
    await tap(option(i < 2 ? 1 : 0));
  }
  const ticket = player.getByRole("img", { name: /4\/6/ });
  await ticket.waitFor();
  await player.waitForTimeout(500);
  await shot(player, "6-result", true);
  if (shots) {
    const data = await ticket.evaluate(async (img) => {
      const c = Object.assign(document.createElement("canvas"), { width: img.naturalWidth, height: img.naturalHeight });
      c.getContext("2d").drawImage(img, 0, 0);
      return c.toDataURL();
    });
    (await import("node:fs")).writeFileSync(`${shots}/7-ticket.png`, Buffer.from(data.split(",")[1], "base64"));
  }
  // Ghép mặt vào phiếu: chỉ trên máy, không có gì gửi đi
  const sent = [];
  player.on("request", (q) => { if (q.method() === "POST" && !q.url().endsWith("/inbox")) sent.push(q.url()); });
  await player.getByLabel("Thêm mặt vào phiếu").setInputFiles(photo);
  await player.getByLabel("Đổi ảnh khác").waitFor({ state: "attached" });
  await player.waitForFunction(() => document.querySelector("img.stamp")?.naturalHeight === 1920);
  assert.deepEqual(sent, [], "ảnh mặt không được gửi đi");
  if (shots) {
    const data = await ticket.evaluate(async (img) => {
      const c = Object.assign(document.createElement("canvas"), { width: img.naturalWidth, height: img.naturalHeight });
      c.getContext("2d").drawImage(img, 0, 0);
      return c.toDataURL();
    });
    (await import("node:fs")).writeFileSync(`${shots}/7-face.png`, Buffer.from(data.split(",")[1], "base64"));
  }
  await player.reload(); // tải lại không phải làm lại, không tính thêm lượt
  await ticket.waitFor();
  await button(player, "Bình luận câu 1", true).click();
  await player.getByLabel("Bình luận câu 1").fill("xem ở abc.com");
  await button(player, "Gửi bình luận").click();
  await player.getByText("không được chứa đường link").waitFor();
  await player.getByLabel("Bình luận câu 1").fill("Rau má ngon mà?");
  await button(player, "Gửi bình luận").click();
  await player.getByText("Bạn bình luận: Rau má ngon mà?").waitFor();
  await player.reload();
  await player.getByText("Bạn bình luận: Rau má ngon mà?").waitFor();
  await contrast(player, "kết quả");
  await shot(player, "6-comment", true);
  await player.getByText("Báo cáo quiz này").click();
  await button(player, "Khác", true).click();
  await player.getByText("Đã gửi báo cáo").waitFor();
  await player.getByRole("link", { name: "Tạo quiz của bạn" }).click();
  await player.getByText("Bạn đang là Nguyễn Trần Bảo Ngọc").waitFor(); // dùng lại tên lúc chơi
  // AI soạn theo chủ đề, ra danh sách để coi lại
  await player.getByLabel("Chủ đề cho AI soạn").fill("trà sữa");
  await player.waitForTimeout(500); // trang đang phóng to vào
  await contrast(player, "ô AI");
  await shot(player, "9-ai", true);
  await button(player, "Soạn", true).click();
  await player.getByText("Đang vắt óc...").waitFor();
  await shot(player, "9-ai-busy", true);
  await player.getByText("AI hay nói xạo").waitFor();
  assert.equal(await player.locator("main ol > li").count(), 3);
  await swipe(player);
  await player.getByRole("heading", { name: "Đố gì đây?" }).waitFor();
  // Đố trend: có đáp án sẵn nhưng vẫn lật từng thẻ, bấm Sau tới Xong là ra danh sách
  await button(player, /Đố trend/).click();
  for (let i = 0; i < 6; i++) {
    await player.getByRole("button", { name: i < 5 ? "Sau" : "Xong", exact: true }).click();
    await player.waitForTimeout(350);
  }
  await player.getByRole("heading", { name: "Xem lại rồi gửi" }).waitFor();
  assert.equal(await player.evaluate(() => JSON.parse(localStorage.draft).source), link.split("/").pop());

  await button(player, "Lấy link chia sẻ").click();
  const trendLink = await player.getByLabel("Link quiz").inputValue();
  assert.match(await (await fetch(trendLink)).text(), /og:title" content="Nguyễn Trần Bảo Ngọc đố bạn: rành trend cỡ nào\?"/);
  const guest = await phone();
  await guest.goto(trendLink);
  await guest.getByLabel("Biệt danh của bạn").fill("Tí");
  await button(guest, "Bắt đầu").click();
  for (const [i, answer] of [2, 0, 3, 1, 2, 0].entries()) {
    await guest.getByText(`Câu ${i + 1}/6`).waitFor();
    if (i === 2) { await swipe(guest, -200); continue; } // bỏ qua câu 3
    await guest.waitForTimeout(400);
    if (i === 5) { // thẻ cuối, chưa chọn mà kéo tiếp: về câu 3 còn thiếu, kéo về lại thẻ cuối
      await swipe(guest, -200);
      await guest.getByText("Câu 3/6").waitFor();
      await swipe(guest);
      await guest.getByText("Câu 6/6").waitFor();
      await guest.waitForTimeout(400);
    }
    await guest.locator("main button[aria-pressed]").nth(answer).tap();
  }
  await guest.getByText("Câu 3/6").waitFor();
  await guest.getByText("Bỏ sót câu này nè").waitFor();
  await guest.reload(); // tải lại vẫn nhớ câu nào còn thiếu
  await guest.getByText("Câu 3/6").waitFor();
  await guest.waitForTimeout(400);
  await guest.locator("main button[aria-pressed]").nth(3).tap(); // lấp xong câu thiếu là nộp luôn
  await guest.getByRole("img", { name: /6\/6/ }).waitFor();
  await guest.waitForTimeout(600);
  await shot(guest, "9-trend");

  // Chủ quiz thấy số đỏ ở icon và ở danh sách, mở ra đọc là hết
  await owner.goto(base);
  const bell = owner.getByRole("link", { name: /^Thông báo/ });
  await owner.getByRole("link", { name: "Thông báo, 3 tin mới" }).waitFor();
  assert.ok(await bell.evaluate((el) => {
    const text = document.createRange(); text.selectNodeContents(document.querySelector("label[for=name]"));
    const a = text.getBoundingClientRect(), b = el.parentElement.getBoundingClientRect();
    return a.right <= b.left || a.top >= b.bottom;
  }), "chuông không được đè chữ");
  await shot(owner, "8-badge");
  await button(owner, /Mở Rieuphen/).click();
  await owner.getByText("3 mới").waitFor();
  assert.ok(await owner.evaluate(() => document.querySelector("header").scrollWidth <= innerWidth), "thanh trên cùng bị tràn");
  await bell.click();
  await owner.getByText("cãi câu 1: Rau má ngon mà?").waitFor();
  await owner.getByText("được 4/6").waitFor();
  await owner.getByRole("link", { name: "Thông báo", exact: true }).waitFor(); // xem rồi thì hết số đỏ
  await owner.waitForTimeout(400);
  await contrast(owner, "thông báo");
  await shot(owner, "8-bell");
  await owner.getByText("cãi câu 1").click();
  await owner.getByText("Rau má ngon mà?").waitFor();
  await contrast(owner, "quản lý");
  await shot(owner, "8-comments", true);
  await owner.goBack();
  await owner.goBack();
  await owner.getByRole("heading", { name: "Đố gì đây?" }).waitFor();
  await owner.waitForTimeout(600);
  assert.equal(await owner.getByText("3 mới").count(), 0, "đã xem thì hết số đỏ");
  await owner.goForward();
  await owner.goForward();
  await owner.getByText("Câu này khó vậy").waitFor();
  await button(owner, /^Trả lời .* câu 1$/).click();
  await owner.getByRole("textbox", { name: /^Trả lời/ }).fill("Ngon thì ăn hết đi");
  await button(owner, "Gửi trả lời").click();
  await owner.getByText("Bạn trả lời: Ngon thì ăn hết đi").waitFor();
  await contrast(owner, "trả lời");
  await shot(owner, "8-reply", true);
  // Người chơi thấy chuông, bấm vào đọc câu trả lời
  const fan = await player.context().newPage();
  await fan.goto(base);
  await fan.getByRole("link", { name: "Thông báo, 2 tin mới" }).click(); // một câu trả lời, một người làm quiz trend của mình
  await fan.getByText("trả lời bạn ở câu 1: Ngon thì ăn hết đi").click();
  await fan.getByText("trả lời: Ngon thì ăn hết đi").waitFor();
  await contrast(fan, "đọc trả lời");
  await shot(fan, "8-reply-player", true);
  await fan.close();
  await button(owner, /^Xóa bình luận/).first().click();
  await owner.getByText("Rau má ngon mà?").waitFor({ state: "detached" });

  // Người tạo xem điểm, câu hỏi đã khóa, nhân bản, xóa
  await owner.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await owner.getByText("Nguyễn Trần Bảo Ngọc").first().waitFor();
  await owner.getByText("4/6").waitFor();
  await owner.getByText("Tùy chọn khác").click();
  assert.equal(await button(owner, "Sửa câu hỏi").count(), 0);
  await shot(owner, "8-manage", true);
  await button(owner, "Nhân bản thành quiz mới").click();
  await cards.nth(5).waitFor();
  await owner.goBack();
  await owner.getByText("Tùy chọn khác").click();
  await button(owner, "Xóa quiz").click();
  await button(owner, "Xóa quiz").click();
  await owner.getByRole("heading", { name: "Đố gì đây?" }).waitFor();
  await player.goto(link);
  await player.getByText("Không tìm thấy quiz").waitFor();

  assert.deepEqual(errors, []);
  console.log("E2E đạt");
} finally {
  await browser.close();
}
