// Chủ hộp tạo link, người lạ hỏi kèm ảnh và ghi âm, chủ trả lời, người khác đọc.
// node features/ask/test/e2e.mjs [địa chỉ app] [thư mục lưu ảnh chụp] [android|iphone]
import assert from "node:assert/strict";
import { chromium, devices, webkit } from "playwright-core";
import { settle } from "../../../core/test/settle.mjs";

const base = process.argv[2] ?? "http://localhost:8787";
const shots = process.argv[3];
const mode = process.argv[4] ?? "android";
const browser = mode === "iphone" ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
const errors = [];
async function phone() {
  const context = await browser.newContext({ ...devices[mode === "iphone" ? "iPhone 13" : "Pixel 5"], locale: "vi-VN" });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  // Máy thử không có micro: đưa vào một tiếng bíp tự tạo, phần ghi âm vẫn chạy thật
  await context.addInitScript(() => {
    if (!navigator.mediaDevices) return;
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext(), tone = audio.createOscillator(), out = audio.createMediaStreamDestination();
      tone.connect(out);
      tone.start();
      await audio.resume();
      return out.stream;
    };
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("Failed to load resource") && errors.push(m.text()));
  return page;
}
async function look(page, name) {
  await page.waitForTimeout(400);
  await settle(page);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${name}: tràn ngang`);
  const small = await page.evaluate(() => [...document.querySelectorAll("button, a, summary, label:has(input)")]
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.height < 43.5 && !el.matches(".sr-only, [aria-hidden=true]"); }).map((el) => el.outerHTML.slice(0, 90)));
  assert.deepEqual(small, [], `${name}: vùng chạm nhỏ`);
  if (shots) await page.screenshot({ path: `${shots}/${mode}-${name}.png`, fullPage: true });
}
const button = (page, name, exact = true) => page.getByRole("button", { name, exact });

try {
  const owner = await phone();
  await owner.goto(`${base}/?theme=noel`);
  await owner.getByRole("button", { name: /Hỏi Lén/ }).click();
  await owner.getByLabel("Bạn là").fill("Bống Hỏi Thử");
  await look(owner, "1-tao");
  await button(owner, "Lấy link hỏi lén").click();
  const link = await owner.getByLabel("Link hỏi lén").inputValue();
  assert.match(link, /\/ask\/[a-z0-9]{8}$/);

  const asker = await phone();
  await asker.goto(link);
  await asker.getByRole("heading", { name: "Hỏi lén Bống Hỏi Thử" }).waitFor();
  await asker.getByLabel("Câu hỏi", { exact: true }).fill("Tấm này chụp ở đâu");
  const png = await asker.screenshot();
  await asker.getByLabel("Thêm ảnh vào câu hỏi").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
  await asker.getByRole("img", { name: "Ảnh sẽ gửi" }).waitFor();
  if (mode === "android") { // ghi âm thêm vào đúng câu đã có ảnh
    await button(asker, "Ghi âm").click();
    await asker.getByRole("button", { name: /^Dừng/ }).waitFor();
    await asker.waitForTimeout(1500);
    await asker.getByRole("button", { name: /^Dừng/ }).click();
    await asker.getByRole("button", { name: "Bỏ ghi âm" }).waitFor();
  }
  await look(asker, "2-hoi");
  await button(asker, "Gửi").click();
  await asker.getByText("Gửi rồi. Chờ trả lời nha.").waitFor();
  await asker.waitForTimeout(1300);
  if (shots) await asker.screenshot({ path: `${shots}/${mode}-da-gui.png` });
  await button(asker, "Hỏi câu nữa").click();
  await asker.getByText("đang chờ trả lời").waitFor();

  await owner.reload();
  await owner.getByRole("heading", { name: "Chờ bạn trả lời (1)" }).waitFor();
  const card = owner.locator("li.sheet").filter({ hasText: "Tấm này chụp ở đâu" });
  await card.getByRole("button", { name: "Chạm để xem ảnh" }).click();
  await card.getByRole("img", { name: "Ảnh kèm câu hỏi" }).waitFor();
  if (mode === "android") {
    await card.getByRole("button", { name: "Chạm để nghe" }).click();
    await card.locator("audio").waitFor();
  }
  await look(owner, "3-hop");
  await card.getByLabel("Câu trả lời", { exact: true }).fill("Ở quán ốc đầu hẻm");
  await card.getByRole("button", { name: "Trả lời" }).click();
  await owner.getByRole("heading", { name: "Đã trả lời" }).waitFor();

  // Bot xem link: thẻ chỉ có tên chủ hộp, không lộ câu hỏi
  const html = await (await fetch(link)).text();
  assert.match(html, /og:title" content="Hỏi lén Bống Hỏi Thử"/);
  assert.match(html, /noindex/);
  assert.ok(!html.includes("quán ốc") && !html.includes("Tấm này"), "thẻ xem trước lộ câu hỏi");

  const bell = await asker.context().newPage(); // người hỏi có tin trong chuông
  await bell.goto(`${base}/notifications`);
  await bell.getByText("trả lời câu bạn hỏi: Ở quán ốc đầu hẻm").waitFor();
  await bell.close();

  const reader = await phone();
  await reader.goto(link);
  await reader.getByText("Ở quán ốc đầu hẻm").waitFor();
  await reader.getByRole("button", { name: "Chạm để xem ảnh" }).click();
  await reader.getByRole("img", { name: "Ảnh kèm câu hỏi" }).waitFor();
  await look(reader, "4-doc");
  await button(reader, "Báo cáo").click();
  await reader.getByRole("button", { name: "Đã báo cáo" }).waitFor();
  await reader.getByRole("link", { name: "Tạo link của bạn" }).click();
  await button(reader, "Lấy link hỏi lén").waitFor();

  // Một máy mở được nhiều link, mỗi link một chủ đề
  await owner.getByRole("link", { name: "← Các link của bạn" }).click();
  await owner.getByLabel("Lấy chủ đề ngẫu nhiên").click();
  const topic = await owner.getByLabel(/^Chủ đề/).inputValue();
  assert.ok(topic.length > 2, "bấm xáo phải ra chủ đề");
  await button(owner, "Lấy link hỏi lén").click();
  await owner.getByRole("heading", { name: topic }).waitFor();
  await button(owner, "Xóa link").click();
  await button(owner, "Bấm lần nữa là xóa hết").click();
  await owner.getByRole("list", { name: "Các link của bạn" }).getByRole("link").click();

  // Xóa hộp cho sạch
  await button(owner, "Xóa link").click();
  await button(owner, "Bấm lần nữa là xóa hết").click();
  await button(owner, "Lấy link hỏi lén").waitFor();

  assert.deepEqual(errors, []);
  console.log(`E2E hỏi lén đạt (${mode})`);
} finally {
  await browser.close();
}
