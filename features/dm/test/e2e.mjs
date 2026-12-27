// Đặt ảnh đại diện, làm quiz rồi nhắn riêng hai chiều.
// node features/dm/test/e2e.mjs [địa chỉ app] [thư mục lưu ảnh chụp] [android|iphone]
import assert from "node:assert/strict";
import { chromium, devices, webkit } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:8787";
const shots = process.argv[3];
const mode = process.argv[4] ?? "android";
const browser = mode === "iphone" ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
const errors = [];
async function phone(name) {
  const context = await browser.newContext({ ...devices[mode === "iphone" ? "iPhone 13" : "Pixel 5"], locale: "vi-VN" });
  await context.addInitScript((name) => { if (!localStorage.name) { localStorage.name = JSON.stringify(name); localStorage["insight:off"] = "test"; } }, name);
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("Failed to load resource") && errors.push(m.text()));
  return page;
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const shot = async (page, name) => shots && page.screenshot({ path: `${shots}/${mode}-${name}.png`, fullPage: true });

try {
  const owner = await phone("Bống Chủ");
  await owner.goto(base);
  const png = await owner.screenshot();
  await owner.getByLabel("Đổi ảnh đại diện").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
  await owner.locator('img[src^="/api/me/avatar/"]').waitFor();
  await shot(owner, "1-home");

  await owner.getByRole("button", { name: /Mở Rieuphen/ }).click();
  await owner.getByRole("button", { name: /Đố trend/ }).click();
  for (let i = 0; i < 6; i++) { await button(owner, i < 5 ? "Sau" : "Xong").click(); await owner.waitForTimeout(350); }
  await button(owner, "Lấy link chia sẻ").click();
  const link = await owner.getByLabel("Link quiz").inputValue();

  const player = await phone("Tí Chơi");
  await player.goto(link);
  await player.locator('img[src^="/api/me/avatar/"]').waitFor();
  await player.getByLabel("Biệt danh của bạn").fill("Tí Chơi");
  await button(player, "Bắt đầu").click();
  for (let i = 1; i <= 6; i++) {
    await player.getByText(`Câu ${i}/6`).waitFor();
    await player.waitForTimeout(400);
    await player.locator("[data-card] button[aria-pressed]").first().click();
  }
  await button(player, "Ảnh của Bống Chủ, bấm để DM").click();
  await player.waitForTimeout(600); // tấm trượt lên xong
  await shot(player, "2-ask");
  await player.getByRole("link", { name: "Gửi DM" }).click();
  await player.getByLabel("Tin DM").waitFor();
  const layout = () => player.evaluate(() => ({ thua: document.documentElement.scrollHeight - innerHeight, day: innerHeight - document.querySelector("main form").getBoundingClientRect().bottom }));
  await player.waitForTimeout(400);
  assert.deepEqual(await layout(), { thua: 0, day: 0 }, "màn nhắn tin không cuộn cả trang, ô nhập nằm sát đáy");
  await player.getByLabel("Tin DM").fill("câu 3 khó quá nha");
  await button(player, "Gửi").click();
  await player.getByText("Còn gửi được 2 tin").waitFor();
  await player.getByRole("listitem").filter({ hasText: "câu 3 khó quá nha" }).waitFor();
  await shot(player, "2-talk");

  await owner.goto(`${base}/notifications`);
  await owner.getByRole("link", { name: /Tí Chơi muốn DM bạn: câu 3 khó quá nha/ }).click();
  await button(owner, "Đồng ý").click();
  await owner.getByLabel("Tin DM").fill("tại bạn tối cổ");
  await button(owner, "Gửi").click();
  await player.getByRole("listitem").filter({ hasText: "tại bạn tối cổ" }).waitFor();
  // Thả cảm xúc, người kia chạm để thả theo, nhấn giữ để xem ai thả
  await button(player, "tại bạn tối cổ").click();
  await button(player, "Thương").click();
  await button(owner, "Thương: 1").click();
  await button(player, "Thương: 2").click({ delay: 700 });
  await player.getByRole("dialog", { name: "Ai đã thả cảm xúc" }).getByText("Bống Chủ").waitFor();
  await shot(player, "2-ai-tha");
  await player.keyboard.press("Escape");
  await button(player, "Thương: 2").waitFor();
  // Đã nhận DM thì gửi được ảnh, người kia chạm mới xem
  await owner.getByLabel("Gửi ảnh").setInputFiles({ name: "b.png", mimeType: "image/png", buffer: png });
  await button(owner, "Gửi ảnh").click();
  await player.getByRole("button", { name: "Chạm để xem ảnh" }).click();
  await player.getByAltText("Ảnh của Bống Chủ").last().waitFor();
  await shot(player, "3-photo");
  await owner.getByLabel("Tin DM").fill("thấy chưa");
  await button(owner, "Gửi").click();
  await player.getByRole("listitem").filter({ hasText: "thấy chưa" }).waitFor();

  // Trả lời đúng một tin, người kia thấy đoạn trích
  await button(owner, "câu 3 khó quá nha").click();
  await button(owner, "Trả lời").click();
  await owner.getByText("Đang trả lời Tí Chơi").waitFor();
  await owner.getByLabel("Tin DM").fill("khó đâu mà khó");
  await button(owner, "Gửi").click();
  await player.getByRole("listitem").filter({ hasText: "khó đâu mà khó" }).getByText("↩ Bạn").waitFor();
  await shot(player, "3-tra-loi");
  await owner.getByLabel("Tin DM").fill("thấy chưa");
  await button(owner, "Gửi").click();
  await player.getByRole("listitem").filter({ hasText: "thấy chưa" }).waitFor();

  await owner.goto(`${base}/dm`);
  await owner.getByText("Bạn: thấy chưa").waitFor();
  // Trong cuộc nhắn, vuốt từ sát mép trái cũng về danh sách
  await owner.getByRole("link", { name: /Tí Chơi/ }).click();
  await owner.getByLabel("Tin DM").waitFor();
  await owner.waitForTimeout(500);
  await owner.evaluate(async () => {
    const target = document.elementFromPoint(5, innerHeight / 2);
    const fire = (type, x) => target.dispatchEvent(Object.defineProperty(new Event(type, { bubbles: true, cancelable: true }), "touches", { value: type === "touchend" ? [] : [{ clientX: x, clientY: innerHeight / 2 }] }));
    fire("touchstart", 5);
    for (let x = 25; x <= 265; x += 40) { await new Promise((r) => setTimeout(r, 16)); fire("touchmove", x); }
    fire("touchend", 265);
  });
  await owner.getByText("Bạn: thấy chưa").waitFor();
  await shot(owner, "3-threads");

  // Ảnh ở bảng điểm và trong Chợ Phèn
  await owner.goto(link.replace("/q/", "/manage/"));
  await button(owner, "Ảnh của Tí Chơi, bấm để DM").click();
  await owner.getByRole("link", { name: "Gửi DM" }).waitFor();
  for (const page of [owner, player]) {
    await page.goto(`${base}/chat/chung`);
    await page.getByLabel("Tin nhắn", { exact: true }).waitFor();
  }
  await owner.getByLabel("Tin nhắn", { exact: true }).fill("chào cả chợ");
  await owner.keyboard.press("Enter");
  await button(player, "Ảnh của Bống Chủ, bấm để DM").first().click();
  await player.getByRole("link", { name: "Gửi DM" }).waitFor();
  await shot(player, "4-chat");

  assert.deepEqual(errors, []);
  console.log(`E2E DM đạt (${mode})`);
} finally {
  await browser.close();
}
