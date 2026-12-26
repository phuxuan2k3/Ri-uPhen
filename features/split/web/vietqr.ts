// Mã VietQR chuyển khoản tới số tài khoản, tạo ngay trên máy.
// Theo "Technical Specifications on NAPAS QR Switching" bản 1.5.2, mục 5.2 và ví dụ 6.3 (QR IBFT):
// https://vietqr.net/portal-service/download/documents/QR_Format_T&C_v1.5.2_EN_102022.pdf
import type { Account } from "./account.ts";

/** Mỗi trường gồm mã, độ dài hai chữ số, rồi nội dung. */
const field = (id: string, value: string) => id + String(value.length).padStart(2, "0") + value;

/** CRC-16: đa thức 0x1021, giá trị đầu 0xFFFF (mục 5.2.15). Nội dung chỉ có chữ ASCII. */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Bỏ dấu và ký tự lạ, vì nội dung chuyển khoản chỉ nên có chữ và số thường. Tối đa 25 ký tự. */
export const plainText = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")
  .replace(/[^A-Za-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 25).trim();

/** Có số tiền thì là mã động (12), không có là mã tĩnh (11). */
export function vietQr(to: Account, amount = 0, note = ""): string {
  const purpose = plainText(note);
  const text = field("00", "01")
    + field("01", amount ? "12" : "11")
    + field("38", field("00", "A000000727") + field("01", field("00", to.bin) + field("01", to.number)) + field("02", "QRIBFTTA"))
    + field("53", "704") // đồng Việt Nam
    + (amount ? field("54", String(amount)) : "")
    + field("58", "VN")
    + (purpose ? field("62", field("08", purpose)) : "")
    + "6304";
  return text + crc16(text);
}
