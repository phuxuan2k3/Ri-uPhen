import { useEffect, useState } from "react";
import { haptic } from "../../../core/web/feel.ts";
import { shareImage } from "../../../core/web/share.ts";
import { awards, money, type Group } from "../shared.ts";
import { drawSummary, SUMMARY } from "./ticket.ts";

/** Phiếu tổng kết để khoe. Vẽ trên máy, không có số tài khoản. */
export function Summary({ group }: { group: Group }) {
  const [image, setImage] = useState<{ url: string; file: File } | null>(null);
  const [note, setNote] = useState("");
  const { rich, freeloader } = awards(group);
  useEffect(() => {
    let url = "", active = true;
    drawSummary(group).then((blob) => {
      if (!active) return;
      haptic("success");
      url = URL.createObjectURL(blob);
      setImage({ url, file: new File([blob], "phieu-chia-tien.png", { type: "image/png" }) });
    }, () => active && setNote("Máy không vẽ được phiếu."));
    return () => { active = false; URL.revokeObjectURL(url); };
  }, [group.version]);

  return (
    <>
      <h1 className="sr-only">Phiếu tổng kết {group.title}</h1>
      <div style={{ aspectRatio: `${SUMMARY.width}/${SUMMARY.height}` }} className="mx-auto max-w-sm">
        {image && <img key={image.url} src={image.url} className="stamp w-full"
          alt={`Phiếu tổng kết ${group.title}. ${rich ? `Đại gia của đêm: ${rich.name}, trả ${money(rich.amount)}.` : ""} ${freeloader ? `Ăn ké: ${freeloader.name}, nợ ${money(freeloader.amount)}.` : ""}`} />}
      </div>
      <button data-track="split-khoe" className="btn-main mt-4 w-full" disabled={!image} onClick={async () => setNote(await shareImage(image!, ""))}>Khoe phiếu</button>
      <p role="status" className="mt-2">{note}</p>
    </>
  );
}
