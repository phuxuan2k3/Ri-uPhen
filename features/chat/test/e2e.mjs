// Thử Chợ Phèn trên trình duyệt thật và Durable Object thật (cần app đang chạy bằng wrangler dev trong folder này).
// node features/chat/test/e2e.mjs [địa chỉ app] [thư mục lưu ảnh chụp] [iphone|small]
// Có đổi công tắc phòng chung trong cơ sở dữ liệu trên máy (--local) rồi bật lại, nên đừng chạy hai lượt cùng lúc.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chromium, devices, webkit } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:8787";
const local = new URL(base).hostname === "localhost"; // link thật thì chỉ thử phòng riêng, không nhắn vào phòng chung
const shots = process.argv[3];
const mode = process.argv[4] ?? "android";
const browser = mode === "iphone" ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
const device = mode === "iphone" ? devices["iPhone 13"] : { ...devices["Pixel 5"], ...(mode === "small" && { viewport: { width: 320, height: 568 } }) };
const errors = [];
const letters = (n) => Array.from({ length: n }, () => "bcdghklmnpqrstvx"[Math.floor(Math.random() * 16)]).join("");
const run = letters(4); // mỗi lượt một tên riêng, vì phòng chung còn nhớ người của lượt trước
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function phone(name, theme = "thuong") {
  const context = await browser.newContext({ ...device, locale: "vi-VN" });
  await context.addInitScript(([name, theme]) => { if (!localStorage.theme) { localStorage.theme = theme; localStorage.name = JSON.stringify(name); } }, [name, theme]);
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|WebSocket connection|ERR_INTERNET_DISCONNECTED/.test(m.text()) && errors.push(m.text()));
  return page;
}
async function shot(page, name) {
  await page.waitForTimeout(450); // hiệu ứng chạy xong
  const overflow = await page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll("main, main div, dialog")].filter((el) => el.clientWidth).map((el) => el.scrollWidth - el.clientWidth)));
  assert.ok(overflow <= 0, `${name}: tràn ngang ${overflow}px`);
  const bad = await page.evaluate(() => [
    ...[...document.querySelectorAll("button, a")].filter((el) => { const r = el.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 39.5); }),
    ...[...document.querySelectorAll("input")].filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16),
  ].map((el) => el.outerHTML.slice(0, 120)));
  assert.deepEqual(bad, [], `${name}: vùng chạm hoặc chữ quá nhỏ`);
  await contrast(page, name);
  if (shots) await page.screenshot({ path: `${shots}/${mode}-${name}.png` });
}
/** Chữ phải đủ tương phản với nền (4.5:1). */
async function contrast(page, where) {
  const bad = await page.evaluate(() => {
    const rgb = (c) => { const x = document.createElement("canvas").getContext("2d"); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data; };
    const lum = (c) => [0, 1, 2].map((i) => { const v = c[i] / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    return [...document.querySelectorAll("main *, header *")].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && el.getClientRects().length && !el.closest(":disabled")).map((el) => {
      let box = el; while (box && !rgb(getComputedStyle(box).backgroundColor)[3]) box = box.parentElement;
      const [a, b] = [lum(rgb(getComputedStyle(el).color)), lum(rgb(getComputedStyle(box ?? document.body).backgroundColor))].sort((x, y) => y - x);
      return [((a + 0.05) / (b + 0.05)).toFixed(2), el.textContent.slice(0, 30)];
    }).filter(([r]) => r < 4.5);
  });
  assert.deepEqual(bad, [], `${where}: chữ khó đọc`);
}
const button = (page, name, exact = false) => page.getByRole("button", { name, exact });
const box = (page) => page.getByLabel("Tin nhắn");
const bubble = (page, text) => page.locator("main button", { hasText: text });
async function say(page, text) { await box(page).fill(text); await button(page, "Gửi", true).click(); }
const ready = (page) => page.getByText(/người đang ở đây/).waitFor();
/** Ô nhập phải nằm trọn trong phần màn hình còn thấy. */
const inputSeen = (page) => box(page).evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= visualViewport.height + visualViewport.offsetTop + 1; });
const sql = (command) => execFileSync("npx", ["wrangler", "d1", "execute", "quiz-db", "--local", "--json", "--command", command], { encoding: "utf8" });

/** Một người vào bằng script, mỗi người một địa chỉ mạng giả (chỉ giả được khi chạy trên máy, Cloudflare chặn hẳn yêu cầu tự khai địa chỉ). */
function robot(room, name) {
  const ip = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join(".")}`;
  const ws = new WebSocket(`${base.replace("http", "ws")}/api/chat/ws/${room}`, { headers: { Origin: base, ...(base.includes("localhost") && { "CF-Connecting-IP": ip }) } });
  const got = [];
  const bot = { ws, got, code: 0, send: (e) => ws.send(JSON.stringify(e)) };
  ws.onmessage = (e) => got.push(JSON.parse(e.data));
  ws.onclose = (e) => { bot.code = e.code; };
  ws.onopen = () => bot.send({ t: "hello", key: letters(20), name });
  bot.until = async (test) => { for (let i = 0; i < 100; i++) { const hit = got.find(test); if (hit) return hit; await wait(50); } throw new Error(`robot ${name} chờ mãi không thấy: ${test}\n${JSON.stringify(got.slice(-3))}`); };
  return bot;
}

try {
  // Lượt trước vừa bật lại công tắc thì phòng chung cần tới một phút mới mở cửa
  for (let i = 0; i < 14; i++) {
    const probe = robot("chung", `người dò ${run}`);
    await Promise.race([probe.until((e) => e.t === "hi"), new Promise((r) => probe.ws.addEventListener("close", r))]);
    probe.ws.close();
    if (probe.got.length) break;
    await wait(5000);
  }

  // --- Số tin mới trên icon Chợ Phèn ---
  const talker = await phone("người nói"), watcher = await phone("người ngó");
  await talker.goto(`${base}/chat`);
  await ready(talker);
  await button(talker, "Ok", true).click();
  const news = `có tin mới nè ${mode} ${Date.now() % 100000}`;
  await say(talker, news);
  await bubble(talker, news).waitFor();
  await watcher.goto(base);
  const badged = watcher.getByRole("button", { name: /^\d+\+?\s*Chợ Phèn$/ });
  await badged.waitFor();
  await badged.click();
  await ready(watcher);
  await bubble(watcher, news).waitFor();
  await watcher.goto(base);
  await watcher.waitForTimeout(1500);
  assert.equal(await badged.count(), 0, "xem rồi thì số trên icon mất");

  // Gửi ảnh: người khác trong phòng chạm mới xem
  await watcher.goto(`${base}/chat`);
  await ready(watcher);
  await talker.waitForTimeout(5000); // phòng chung không cho gửi dồn
  await talker.getByLabel("Gửi ảnh").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await talker.screenshot() });
  await talker.getByRole("button", { name: "Gửi ảnh", exact: true }).click();
  await watcher.getByRole("button", { name: "Chạm để xem ảnh" }).last().click();
  await watcher.getByAltText(/^Ảnh của người nói/).last().waitFor();
  for (const p of [talker, watcher]) await p.context().close();

  // --- Phòng riêng: mở, gửi link, hai người trùng tên ---
  const owner = await phone("thần cồn");
  await owner.goto(base);
  await button(owner, "Chợ Phèn").click();
  await ready(owner);
  await owner.getByText("đừng để lộ thông tin riêng").waitFor();
  if (shots) await owner.screenshot({ path: `${shots}/${mode}-0-first.png` });
  await button(owner, "Ok", true).click();
  await owner.reload();
  await ready(owner);
  assert.equal(await owner.getByText("đừng để lộ thông tin riêng").count(), 0, "lời dặn chỉ hiện lần đầu");
  assert.equal(await owner.locator("footer").count(), 0, "phòng chat không có chân trang");
  await owner.getByRole("link", { name: "Mở phòng riêng" }).click();
  await shot(owner, "1-new");
  await owner.getByLabel("Phòng tên gì").fill("gọi 0912 345 678");
  await button(owner, "Mở phòng", true).click();
  await owner.getByText("không được chứa số điện thoại").waitFor();
  await owner.getByLabel("Phòng tên gì").fill("xóm <b>nhiều chuyện</b>");
  await button(owner, "Mở phòng", true).click();
  await owner.getByText("Chưa ai nói gì hết trơn").waitFor();
  await shot(owner, "2-empty");
  const link = owner.url();
  assert.match(link, /\/chat\/[a-z0-9]{10}$/, "địa chỉ không được chứa mã chủ phòng");
  await owner.evaluate(() => {
    window.sent = [];
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data) => void window.sent.push(data) });
  });
  await button(owner, "Gửi link").click();
  assert.deepEqual(await owner.evaluate(() => window.sent), [{ url: link }], "chỉ gửi đúng cái link");

  const html = await fetch(link);
  const page = await html.text();
  assert.match(html.headers.get("x-robots-tag"), /noindex/);
  assert.match(page, /og:title" content="Vô phòng &quot;xóm (<|&lt;)b(>|&gt;)nhiều chuyện/);
  assert.match(page, /og:image" content="https?:\/\/[^"]+\/og\/custom\.png"/);
  assert.equal((await fetch(`${base}/chat/aaaaaaaaaa`)).status, 404);
  assert.match(await (await fetch(`${base}/chat`)).text(), /og:title" content="Chợ Phèn/);

  const guest = await phone("Thần Cồn", "noel");
  await guest.goto(link);
  await ready(guest);
  await owner.getByText("2 người đang ở đây").waitFor();
  const twin = (await guest.getByText(/^Bạn là/).textContent()).replace("Bạn là ", "");
  assert.match(twin, /^Thần Cồn #\d{2}$/, "trùng tên phải có đuôi số");

  // --- Đang nhập: hiện, rồi tự tắt; tin tới dưới 1 giây ---
  await box(guest).pressSequentially("alo");
  await owner.getByText(`${twin} đang nhập...`).waitFor({ timeout: 1500 });
  await owner.getByText("đang nhập...").waitFor({ state: "detached", timeout: 6500 });
  await box(guest).fill("alo alo có ai hông");
  await owner.getByText("đang nhập...").waitFor();
  // Đo trong trang, để không tính thời gian của công cụ điều khiển trình duyệt
  await guest.evaluate(() => document.querySelector("form").addEventListener("submit", () => { window.sentAt = Date.now(); }));
  await owner.evaluate(() => new MutationObserver((_, me) => { if (document.querySelector("main").textContent.includes("alo alo có ai hông")) { window.gotAt = Date.now(); me.disconnect(); } }).observe(document.querySelector("main"), { childList: true, subtree: true }));
  await button(guest, "Gửi", true).click();
  await bubble(owner, "alo alo có ai hông").waitFor();
  const took = (await owner.evaluate(() => window.gotAt)) - (await guest.evaluate(() => window.sentAt));
  assert.ok(took < 1000, `tin phải tới dưới 1 giây: ${took}ms`);
  assert.equal(await owner.getByText("đang nhập...").count(), 0, "tin tới thì hết đang nhập");
  assert.equal(await box(guest).evaluate((el) => el === document.activeElement), true, "gửi xong con trỏ vẫn ở ô nhập");

  // Gõ dồn: máy chủ bắt chờ, tin vẫn tới đủ và đúng thứ tự
  for (const t of ["dồn một", "dồn hai", "dồn ba"]) await say(guest, t);
  await bubble(owner, "dồn ba").waitFor();
  assert.deepEqual(await owner.locator("main button", { hasText: /^dồn/ }).allTextContents(), ["dồn một", "dồn hai", "dồn ba"]);
  // Tin bị từ chối: báo lý do, chạm vào thì chữ về lại ô nhập
  await say(guest, "vô abc.com nha");
  await guest.getByText("không được chứa đường link").waitFor();
  await box(guest).fill("");
  await say(guest, "có g4i g0i hông");
  await guest.getByText("Câu này chợ không cho nói nha").waitFor();
  await shot(guest, "3-refused");
  await bubble(guest, "có g4i g0i hông").click();
  assert.equal(await box(guest).inputValue(), "có g4i g0i hông");
  await box(guest).fill("");
  await say(owner, "<img src=x onerror=alert(1)> chữ thuần thôi");
  await bubble(guest, "<img src=x onerror=alert(1)>").waitFor();

  // --- Cảm xúc ---
  await bubble(owner, "alo alo").click();
  await shot(owner, "4-sheet");
  await button(owner, "Cười xỉu").click();
  await guest.getByLabel("1 cười xỉu").waitFor();
  // Như Messenger: chạm vào cảm xúc là thả theo, chạm lại là gỡ, nhấn giữ là xem ai thả
  await button(guest, "Cười xỉu: 1").click();
  await button(owner, "Cười xỉu: 2").waitFor();
  await button(guest, "Cười xỉu: 2").click();
  await button(guest, "Cười xỉu: 1").click({ delay: 700 });
  await guest.getByRole("dialog", { name: "Ai đã thả cảm xúc" }).getByRole("listitem").waitFor();
  await shot(guest, "4-ai-tha");
  await guest.keyboard.press("Escape");
  await button(guest, "Cười xỉu: 1").waitFor();
  await bubble(guest, "alo alo").click();
  await shot(guest, "4-sheet-noel");
  assert.equal(await button(guest, "Xóa tin này").count(), 0, "người thường không có nút xóa");
  await button(guest, "Cua khen").click();
  await owner.getByLabel("1 cua khen, 1 cười xỉu").waitFor();

  // --- Mất mạng 30 giây: không mất, không lặp ---
  await guest.context().setOffline(true);
  await guest.getByText("Mất mạng, đang nối lại").waitFor();
  await say(guest, "nhắn lúc rớt mạng");
  await guest.getByText("Đang gửi...").waitFor();
  await say(owner, "lúc bạn vắng một");
  await wait(1200);
  await say(owner, "lúc bạn vắng hai");
  await wait(28_000);
  await guest.context().setOffline(false);
  for (const p of [guest, owner]) for (const t of ["lúc bạn vắng một", "lúc bạn vắng hai", "nhắn lúc rớt mạng"]) {
    await bubble(p, t).first().waitFor({ timeout: 20_000 });
  }
  await guest.getByText("Đang gửi...").waitFor({ state: "detached" });
  await guest.reload();
  await ready(guest);
  for (const p of [guest, owner]) {
    const all = await p.locator("main button[aria-haspopup]").allTextContents();
    assert.equal(new Set(all).size, all.length, `lặp tin: ${all}`);
    assert.equal(all.length, 8, `thiếu tin: ${all}`);
  }
  assert.equal((await guest.getByText(/^Bạn là/).textContent()).replace("Bạn là ", ""), twin, "vào lại vẫn đúng đuôi số");

  // --- Bàn phím mở (màn hình thấp lại): ô nhập vẫn thấy, danh sách vẫn ở cuối ---
  const size = guest.viewportSize();
  await guest.setViewportSize({ width: size.width, height: Math.round(size.height * 0.55) });
  await guest.waitForTimeout(300);
  assert.ok(await inputSeen(guest), "bàn phím che ô nhập");
  const last = () => bubble(guest, "nhắn lúc rớt mạng").evaluate((el) => el.getBoundingClientRect().bottom <= document.querySelector("form").getBoundingClientRect().top);
  for (let i = 0; i < 20 && !(await last()); i++) await guest.waitForTimeout(100);
  assert.ok(await last(), "tin cuối phải còn thấy");
  await shot(guest, "5-keyboard-noel");
  await guest.setViewportSize(size);
  await shot(guest, "5-room-noel");
  await shot(owner, "5-room");

  // --- Đang đọc tin cũ thì không bị kéo xuống ---
  for (let i = 0; i < 9; i++) { await say(owner, `tin dài cho cuộn được số ${"một hai ba bốn năm sáu bảy tám chín".split(" ")[i]} nè bà con cô bác ơi`); }
  await bubble(guest, "số chín").waitFor({ timeout: 20_000 });
  const scroller = guest.locator("main .overscroll-contain");
  await scroller.evaluate((el) => el.scrollTo(0, 0));
  await guest.waitForTimeout(200);
  await say(owner, "tin mới tinh");
  await guest.getByText("1 tin mới").waitFor();
  assert.ok(await scroller.evaluate((el) => el.scrollTop < 50), "đang đọc tin cũ mà bị kéo xuống");
  await button(guest, "1 tin mới").click();
  assert.ok(await scroller.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight < 2));

  // --- Chặn trên máy mình ---
  await bubble(guest, "tin mới tinh").click();
  await button(guest, /^Chặn/).click();
  assert.equal(await bubble(guest, "tin mới tinh").count(), 0);
  await guest.getByText("Đang chặn 1 người. Bỏ chặn").evaluate((el) => el.click());
  await bubble(guest, "tin mới tinh").waitFor();

  // --- Chủ phòng: xóa, khóa, mời ra; người thường gửi lệnh thẳng cũng không được ---
  const room = link.split("/").pop();
  const rogue = robot(room, "kẻ phá");
  const hi = await rogue.until((e) => e.t === "hi");
  assert.equal(hi.room.owner, false);
  const target = hi.messages.find((m) => m.text === "dồn hai");
  rogue.send({ t: "del", id: target.id });
  rogue.send({ t: "kick", by: target.who.id });
  rogue.send({ t: "lock", on: true });
  await wait(500);
  assert.equal(await bubble(owner, "dồn hai").count(), 1, "người thường xóa được tin");
  assert.equal(await guest.getByText(/người đang ở đây/).count(), 1);
  assert.equal(await owner.getByRole("switch", { name: "Khóa phòng" }).getAttribute("aria-checked"), "false");
  rogue.ws.close();
  await bubble(owner, "dồn hai").click();
  await button(owner, "Xóa tin này").click();
  await bubble(guest, "dồn hai").waitFor({ state: "detached" });
  await owner.getByRole("switch", { name: "Khóa phòng" }).click();
  await owner.locator('[role=switch][aria-checked=true][aria-label="Khóa phòng"]').waitFor();
  const late = await phone("tới trễ");
  await late.goto(link);
  await late.getByRole("heading", { name: "Phòng khóa cửa rồi" }).waitFor();
  await shot(late, "6-locked");
  await guest.reload();
  await ready(guest); // người cũ vẫn vào được
  await bubble(owner, "dồn ba").click();
  await button(owner, /^Mời .* ra khỏi phòng/).click();
  await guest.getByRole("heading", { name: "Bạn bị mời ra rồi" }).waitFor();
  await shot(guest, "6-kicked-noel");
  await guest.reload();
  await guest.getByRole("heading", { name: "Bạn bị mời ra rồi" }).waitFor();
  await owner.getByText("1 người đang ở đây").waitFor();

  if (local) {
  // --- Phòng chung: đổi tên tại chỗ, báo cáo 3 người thì ẩn, 3 tin bị ẩn thì khóa gửi ---
  await owner.goto(`${base}/chat`);
  await ready(owner);
  await button(owner, /^Bạn là/).click();
  await owner.getByLabel("Vô chợ với tên").fill(`bà bán cá ${run}`);
  await shot(owner, "7-name");
  await button(owner, "Xong", true).click();
  await button(owner, `Bạn là bà bán cá ${run}`).waitFor();
  await ready(owner);
  const bad = robot("chung", `ba trợn ${run}`), judges = [robot("chung", `a ${run}`), robot("chung", `b ${run}`)];
  for (const b of [bad, ...judges]) await b.until((e) => e.t === "hi");
  for (let i = 0; i < 3; i++) {
    const text = `nói bậy ${letters(6)}`;
    bad.send({ t: "say", cid: letters(10), text });
    const { m } = await judges[0].until((e) => e.t === "msg" && e.m.text === text);
    await bubble(owner, text).waitFor();
    if (!i) {
      await say(owner, `cá tươi đây ${run}`);
      await bubble(owner, `cá tươi đây ${run}`).first().waitFor();
      bad.send({ t: "typing" });
      await owner.getByText(`ba trợn ${run} đang nhập...`).waitFor();
      await shot(owner, "7-public");
    }
    for (const j of judges) j.send({ t: "report", id: m.id });
    await wait(400);
    assert.equal(await bubble(owner, text).count(), 1, "mới 2 người báo cáo thì chưa ẩn");
    await bubble(owner, text).click();
    await button(owner, "Báo cáo tin này").click();
    await bubble(owner, text).waitFor({ state: "detached" });
    await wait(3100);
  }
  bad.send({ t: "say", cid: "saukhikhoa", text: "còn nói được hông" });
  assert.match((await bad.until((e) => e.t === "no" && e.cid === "saukhikhoa")).why, /hết hôm nay/);
  const kept = JSON.parse(sql(`SELECT * FROM chat_reports WHERE name = 'ba trợn ${run}'`))[0].results;
  assert.deepEqual(kept.map((r) => [r.reports, r.hidden]), [[3, 1], [3, 1], [3, 1]], "chủ dự án phải xem lại được tin bị báo cáo");

  // --- Gỡ tin và tắt phòng chung bằng lệnh, có tác dụng trong một phút dù không ai nhắn ---
  const gone = `tin cần gỡ ${letters(6)}`;
  judges[1].send({ t: "say", cid: letters(10), text: gone });
  const { m } = await judges[0].until((e) => e.t === "msg" && e.m.text === gone);
  judges[0].send({ t: "report", id: m.id });
  await wait(500);
  sql(`UPDATE chat_reports SET removed = 1 WHERE id = 'chung-${m.id}'`);
  await bubble(owner, gone).waitFor({ state: "detached", timeout: 65_000 });
  sql("UPDATE chat_config SET value = 'off' WHERE key = 'public_room'");
  await owner.getByRole("heading", { name: "Phòng chung đang nghỉ" }).waitFor({ timeout: 65_000 });
  await wait(300);
  assert.deepEqual(judges.map((j) => j.code), [4001, 4001], "mọi người phải bị đưa ra");
  await shot(owner, "8-off");
  await owner.reload();
  await owner.getByRole("heading", { name: "Phòng chung đang nghỉ" }).waitFor();
  await owner.getByRole("link", { name: "Mở phòng riêng" }).click();
  await button(owner, "Mở phòng", true).click();
  await owner.getByText("Chưa ai nói gì hết trơn").waitFor(); // vẫn mở được phòng riêng
  await owner.goBack(); // lùi thẳng về phòng chung, không qua ô đặt tên
  await owner.getByRole("heading", { name: "Phòng chung đang nghỉ" }).waitFor();

  } else {
    await owner.goto(`${base}/chat`);
    await ready(owner);
    await owner.getByRole("link", { name: "Mở phòng riêng" }).waitFor();
  }

  // --- Nhắc tên: chạm "Trả lời", người được nhắc có tin trong chuông ---
  const chu = await phone(`chủ ${run}`);
  await chu.goto(`${base}/chat/new`);
  await chu.getByLabel("Phòng tên gì").fill("xóm nhắc tên");
  await button(chu, "Mở phòng", true).click();
  await ready(chu);
  await say(chu, "ai rảnh hông");
  const ban = await phone(`bạn ${run}`);
  await ban.goto(chu.url());
  await ready(ban);
  await box(ban).pressSequentially("@ch"); // gõ @ là có gợi ý tên
  await button(ban, `@chủ ${run}`, true).click();
  assert.equal(await box(ban).inputValue(), `@chủ ${run} `);
  await box(ban).fill("");
  await bubble(ban, "ai rảnh hông").click();
  await button(ban, "Trả lời", true).click();
  await ban.getByText(`Đang trả lời chủ ${run}`).waitFor();
  await box(ban).pressSequentially("tui nè");
  await button(ban, "Gửi", true).click();
  await bubble(chu, "tui nè").waitFor();
  await chu.getByText("↩ Bạn").waitFor(); // người được trả lời thấy đoạn trích tin mình
  // Vuốt một tin sang trái cũng là trả lời
  await bubble(chu, "tui nè").evaluate(async (el) => {
    const { x, y } = el.getBoundingClientRect();
    const fire = (type, at) => el.dispatchEvent(Object.defineProperty(new Event(type, { bubbles: true, cancelable: true }), "touches", { value: type === "touchend" ? [] : [{ clientX: at, clientY: y + 5 }] }));
    fire("touchstart", x + 90);
    for (let at = x + 70; at >= x; at -= 20) { await new Promise((r) => setTimeout(r, 16)); fire("touchmove", at); }
    fire("touchend", x);
  });
  await chu.getByText(`Đang trả lời bạn ${run}`).waitFor();
  await chu.getByLabel("Thôi trả lời").click();
  await chu.goto(`${base}/notifications`);
  await chu.getByText(`bạn ${run} nhắc bạn ở xóm nhắc tên`).waitFor();

  assert.deepEqual(errors, []);
  console.log(`E2E chat đạt (${mode}${local ? "" : ", chỉ phòng riêng"})`);
} finally {
  if (local) sql("UPDATE chat_config SET value = 'on' WHERE key = 'public_room'");
  await browser.close();
}
