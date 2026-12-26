import { pickLine } from "../../../core/text.ts";
import { openTicket, TICKET_WIDTH } from "../../../core/web/ticket.ts";

export const TICKET = { width: TICKET_WIDTH, height: 1420 };

const LINES = ["Miệng nói đi, chân ở nhà", "Hẹn cho có, tới thì không", "Seen kèo, bơ bạn", "Lần sau cọc bằng dép"];

/** Vẽ phiếu Trùm xù kèo, trả về ảnh PNG. Không ghi giờ và chỗ, vì phiếu hay được đăng công khai. */
export async function drawTicket(input: { player: string; title: string }): Promise<Blob> {
  const t = await openTicket(TICKET.height, "dead");
  const { ctx, W, INK, RED, GREEN, TEXT, write } = t;
  write("PHIẾU TRÙM XÙ KÈO", 235, 112, RED);
  write("Phát cho", 330, 42, TEXT, true);
  write(input.player, 430, 100, INK);
  ctx.setLineDash([4, 12]);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(220, 462);
  ctx.lineTo(W - 220, 462);
  ctx.stroke();
  ctx.setLineDash([]);
  write("vì đã hứa đi rồi mất tích ở kèo", 540, 40, TEXT, true);
  write(input.title, 625, 64, INK);
  ctx.drawImage(t.crab, W / 2 - 215, 665, 430, 430);
  t.stamp("TRÙM XÙ", W / 2 + 190, 1080);
  write(pickLine(LINES, input.player + input.title), 1235, 44, TEXT, true);
  write("RiêuPhen", 1330, 48, GREEN);
  return t.done();
}
