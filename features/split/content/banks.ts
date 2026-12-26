/**
 * Ngân hàng nhận được tiền qua VietQR, kèm mã BIN.
 * Lấy từ https://api.vietqr.io/v2/banks ngày 27/12/2026 (các dòng có transferSupported và lookupSupported),
 * và chỉ giữ dòng có cùng mã BIN trong gói npm vietnam-qr-pay 1.6.0. Bỏ ví điện tử. Đừng thêm mã BIN theo trí nhớ.
 */
export interface Bank { bin: string; name: string }

export const POPULAR_BANKS: Bank[] = [
  { bin: "970436", name: "Vietcombank" },
  { bin: "970422", name: "MB Bank" },
  { bin: "970407", name: "Techcombank" },
  { bin: "970415", name: "VietinBank" },
  { bin: "970418", name: "BIDV" },
  { bin: "970405", name: "Agribank" },
  { bin: "970416", name: "ACB" },
  { bin: "970432", name: "VPBank" },
  { bin: "970423", name: "TPBank" },
  { bin: "970441", name: "VIB" },
  { bin: "970403", name: "Sacombank" },
];
export const OTHER_BANKS: Bank[] = [
  { bin: "970425", name: "ABBANK" },
  { bin: "970409", name: "Bac A Bank" },
  { bin: "970438", name: "BaoViet Bank" },
  { bin: "970454", name: "BVBank (Bản Việt)" },
  { bin: "546034", name: "Cake by VPBank" },
  { bin: "422589", name: "CIMB" },
  { bin: "970446", name: "Co-opBank" },
  { bin: "970431", name: "Eximbank" },
  { bin: "970437", name: "HDBank" },
  { bin: "970434", name: "Indovina Bank" },
  { bin: "668888", name: "KBank (Kasikornbank)" },
  { bin: "970452", name: "KienlongBank" },
  { bin: "970449", name: "LPBank" },
  { bin: "970414", name: "MBV (OceanBank cũ)" },
  { bin: "970426", name: "MSB" },
  { bin: "970428", name: "Nam A Bank" },
  { bin: "970419", name: "NCB" },
  { bin: "970448", name: "OCB" },
  { bin: "970430", name: "PGBank" },
  { bin: "970412", name: "PVcomBank" },
  { bin: "970400", name: "Saigonbank" },
  { bin: "970429", name: "SCB" },
  { bin: "970440", name: "SeABank" },
  { bin: "970443", name: "SHB" },
  { bin: "970424", name: "Shinhan Bank" },
  { bin: "546035", name: "Ubank by VPBank" },
  { bin: "970444", name: "VCBNeo (CBBank cũ)" },
  { bin: "970427", name: "VietABank" },
  { bin: "970433", name: "Vietbank" },
  { bin: "970457", name: "Woori Bank" },
];
export const BANKS = [...POPULAR_BANKS, ...OTHER_BANKS];
