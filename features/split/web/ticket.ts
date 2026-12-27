import { openTicket, TICKET_WIDTH } from "../../../core/web/ticket.ts";
import { awards, money, totalOf, type Group } from "../shared.ts";

export const SUMMARY = { width: TICKET_WIDTH, height: 1520 };

/** Vẽ phiếu tổng kết, trả về ảnh PNG. */
export async function drawSummary(group: Group): Promise<Blob> {
  const { rich, freeloader } = awards(group);
  const t = await openTicket(SUMMARY.height, "cool");
  const { ctx, W, INK, RED, GREEN, TEXT, write } = t;
  const rule = (y: number) => {
    ctx.save();
    ctx.setLineDash([4, 12]);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(220, y);
    ctx.lineTo(W - 220, y);
    ctx.stroke();
    ctx.restore();
  };
  write("PHIẾU CHIA TIỀN", 235, 124, RED);
  write(group.title, 340, 76, INK);
  write(`${group.members.length} người, hết ${money(totalOf(group.expenses))}`, 410, 42, TEXT, true);
  rule(455);

  write("Đại gia của đêm", 555, 46, TEXT, true);
  if (rich) {
    write(rich.name, 675, 112, RED);
    write(`trả tận ${money(rich.amount)}`, 745, 42, TEXT, true);
  }
  rule(800);
  write("Ăn ké", 895, 46, TEXT, true);
  write(freeloader?.name ?? "Không có ai", 1010, 104, INK);
  write(freeloader ? `còn nợ ${money(freeloader.amount)}` : "nhóm này sòng phẳng ghê", 1080, 42, TEXT, true);
  ctx.drawImage(t.crab, W / 2 - 125, 1115, 250, 250);
  write("Rieuphen", 1430, 48, GREEN);
  return t.done();
}
