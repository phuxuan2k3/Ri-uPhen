import { useEffect, useState } from "react";
import { shareImage, copyText } from "../../../core/web/share.ts";
import { haptic } from "../../../core/web/feel.ts";
import { money, type Transfer } from "../shared.ts";
import { bankName, type Account } from "./account.ts";
import { drawQr, QR_IMAGE } from "./qrImage.ts";

/** Ảnh QR kèm số tài khoản. Là ảnh thật nên lưu được vào máy rồi mở bằng app ngân hàng. */
export function QrCard(props: { account: Account; amount: number; from: string; to: string }) {
  const { amount, from, to } = props;
  const { bin, number } = props.account;
  // Đổi người hay đổi tiền thì giấu ảnh cũ ngay, kẻo quét nhầm mã của người trước
  const key = [bin, number, amount, from, to].join("|");
  const [drawn, setImage] = useState<{ key: string; url: string; file: File } | null>(null);
  const image = drawn?.key === key ? drawn : null;
  const [note, setNote] = useState("");
  useEffect(() => {
    let url = "", active = true;
    setNote("");
    drawQr({ bin, number }, amount, from, to).then((blob) => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setImage({ key, url, file: new File([blob], "chuyen-tien.png", { type: "image/png" }) });
    }, () => active && setNote("Máy không vẽ được mã QR, bạn chép số tài khoản nhé."));
    return () => { active = false; URL.revokeObjectURL(url); };
  }, [key]);

  return (
    <div>
      <div style={{ aspectRatio: `${QR_IMAGE.width}/${QR_IMAGE.height}` }} className="mx-auto w-full max-w-72 overflow-hidden rounded-xl border-2 border-line bg-white">
        {image && <img src={image.url} alt={`Mã QR chuyển ${money(amount)} cho ${to}, ${bankName(bin)} ${number}`} className="w-full" />}
      </div>
      <div className="flex flex-wrap justify-center gap-x-6">
        <button data-track="split-luu-qr" className="link" disabled={!image} onClick={async () => setNote(await shareImage(image!, ""))}>Lưu ảnh QR</button>
        <button className="link" onClick={async () => {
          const ok = await copyText(number);
          haptic(ok ? "success" : "error");
          setNote(ok ? "Đã chép số tài khoản." : "Chưa chép được, bạn nhập tay nhé.");
        }}>Chép số tài khoản</button>
      </div>
      <p role="status" className="text-center">{note}</p>
    </div>
  );
}

/** Người nhận tiền giơ máy ra: chọn ai đang đứng trước mặt, người đó quét. */
export function QrDesk({ account, transfers, nameOf }: { account: Account; transfers: Transfer[]; nameOf: (id: string) => string }) {
  const [picked, setPicked] = useState(transfers[0]!.id);
  const now = transfers.find((t) => t.id === picked) ?? transfers[0]!;
  return (
    <>
      <h1>Ai quét đây?</h1>
      <div className="mt-3 mb-4 flex flex-wrap gap-2">
        {transfers.map((t) => (
          <button data-track="split-qr-nguoi" key={t.id} aria-pressed={t === now} onClick={() => setPicked(t.id)}
            className={`press min-h-11 max-w-full rounded-xl px-4 py-2 font-semibold break-words ${t === now ? "bg-brand text-on-brand" : "bg-tint text-text"}`}>{nameOf(t.from)}</button>
        ))}
      </div>
      <QrCard account={account} amount={now.amount} from={nameOf(now.from)} to={nameOf(now.to)} />
    </>
  );
}
