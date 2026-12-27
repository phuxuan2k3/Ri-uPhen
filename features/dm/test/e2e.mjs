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
  await button(player, "Ảnh của Bống Chủ, bấm để nhắn riêng").click();
  await player.waitForTimeout(600); // tấm trượt lên xong
  await shot(player, "2-ask");
  await button(player, "Gửi yêu cầu nhắn riêng").click();
  await player.getByText("Đợi Bống Chủ đồng ý").waitFor();
  await owner.goto(`${base}/notifications`);
  await owner.getByRole("link", { name: /Tí Chơi muốn nhắn riêng/ }).click();
  await button(owner, "Đồng ý").click();
  await player.getByLabel("Tin nhắn riêng").fill("câu 3 khó quá nha");
  await button(player, "Gửi").click();
  await player.getByRole("listitem").filter({ hasText: "câu 3 khó quá nha" }).waitFor();
  await shot(player, "2-talk");

  await owner.goto(`${base}/notifications`);
  await owner.getByRole("link", { name: /Tí Chơi nhắn riêng: câu 3 khó quá nha/ }).click();
  await owner.getByLabel("Tin nhắn riêng").fill("tại bạn tối cổ");
  await button(owner, "Gửi").click();
  await player.getByRole("listitem").filter({ hasText: "tại bạn tối cổ" }).waitFor();
  await owner.goto(`${base}/dm`);
  await owner.getByText("Bạn: tại bạn tối cổ").waitFor();
  await shot(owner, "3-threads");

  // Ảnh ở bảng điểm và trong Chợ Phèn
  await owner.goto(link.replace("/q/", "/manage/"));
  await button(owner, "Ảnh của Tí Chơi, bấm để nhắn riêng").click();
  await button(owner, "Gửi yêu cầu nhắn riêng").waitFor();
  for (const page of [owner, player]) {
    await page.goto(`${base}/chat/chung`);
    await page.getByLabel("Tin nhắn", { exact: true }).waitFor();
  }
  await owner.getByLabel("Tin nhắn", { exact: true }).fill("chào cả chợ");
  await owner.keyboard.press("Enter");
  await button(player, "Ảnh của Bống Chủ, bấm để nhắn riêng").first().click();
  await button(player, "Gửi yêu cầu nhắn riêng").waitFor();
  await shot(player, "4-chat");

  assert.deepEqual(errors, []);
  console.log(`E2E nhắn riêng đạt (${mode})`);
} finally {
  await browser.close();
}
