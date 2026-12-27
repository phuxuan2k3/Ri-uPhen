import { MOODS } from "../../../core/web/crab.ts";
import type { Picture } from "../../../core/web/photo.ts";
import { openTicket } from "../../../core/web/ticket.ts";
import { isAboutOwner, verdict, type Kind } from "../shared.ts";

/** Có ảnh mặt thì phiếu dài bằng khổ story 9:16. */
export const TICKET = { width: 1080, height: 1520, storyHeight: 1920 };

/** Vẽ phiếu ghi điểm, trả về ảnh PNG. */
export async function drawTicket(input: { kind: Kind; player: string; owner: string; score: number; total: number; photo: Picture | null }): Promise<Blob> {
  const { title, line, level } = verdict(input.kind, input.score, input.total, input.player);
  const t = await openTicket(input.photo ? TICKET.storyHeight : TICKET.height, MOODS[level]!);
  const { ctx, W, INK, RED, GREEN, TEXT, write } = t;
  const heading = input.kind === "couple" ? "PHIẾU NGƯỜI YÊU" : isAboutOwner(input.kind) ? "PHIẾU HIỂU BẠN" : input.kind === "trend" ? "PHIẾU RÀNH TREND" : "PHIẾU GIẢI ĐỐ";
  const reason = isAboutOwner(input.kind) ? `vì đã trả lời đúng về ${input.owner}` : `vì đã giải câu đố của ${input.owner}`;
  const writeScore = (y: number, size: number) => {
    write(`${input.score}/${input.total}`, y, size, RED);
    t.circle(y, size);
  };

  if (input.photo) {
    write(heading, 205, 110, RED);
    write(input.player, 320, 92, INK);
    t.photo(input.photo, 790, 780);
    t.stamp(title, W / 2 - 60, 1165);
    ctx.drawImage(t.crab, W - 290, 1370, 210, 210);
    writeScore(1545, 250);
    write(line, 1690, 44, TEXT, true);
    write(reason, 1755, 34, TEXT, true);
    write("Rieuphen", 1835, 46, GREEN);
  } else {
    write(heading, 235, 124, RED);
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
    write(reason, 535, 42, TEXT, true);
    writeScore(850, 330);
    write(title, 1040, 104, INK);
    write(line, 1115, 40, TEXT, true);
    ctx.drawImage(t.crab, W / 2 - 120, 1135, 240, 240);
    write("Rieuphen", 1430, 48, GREEN);
  }
  return t.done();
}
