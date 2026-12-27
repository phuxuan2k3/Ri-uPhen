import { crabMarkup, type Mood } from "../../../core/web/crab.ts";

// Ảnh meme của bộ câu hỏi có sẵn, tự vẽ: con cua, một đạo cụ, một câu chữ. Không dùng ảnh trên mạng.
// Quiz đã tạo trỏ vào tên ở đây, nên chỉ thêm hoặc đổi nét vẽ, đừng xóa tên cũ. Câu chữ không được lộ đáp án.
export const MEMES: Record<string, [Mood, string, string]> = {
  "khoe": ["cool", "💅", "ÁC MÀ CÒN KHOE"],
  "tui-mu": ["happy", "🎁", "KHUI TRÚNG HÀNG HIẾM"],
  "bo-vai": ["sweat", "🎤", "CHỊ NÓI EM À?"],
  "phuot": ["dead", "🛵", "2 GIỜ SÁNG ĐÓ BẠN"],
  "niche": ["cool", "🎧", "GU KHÁ NICHE"],
  "noi-da-ga": ["cry", "🎬", "NỔI HẾT DA GÀ"],
  "vap-te": ["sweat", "🍌", "CRUSH NHÌN KÌA"],
  "du-an-ma": ["dead", "👻", "DỰ ÁN MA"],
  "deadline": ["cry", "⏳", "DEADLINE DÍ"],
  "tieu-roi": ["sweat", "💘", "ÔI TIÊU RỒI"],
  "tieng-trung": ["happy", "🀄", "YẾU TIẾNG TRUNG"],
  "bien-hinh": ["cool", "🦢", "BIẾN HÌNH"],
  "tang-tang": ["happy", "🎶", "TẰNG TẰNG TẮNG TĂNG"],
  "tong-ket": ["happy", "📊", "TỔNG KẾT CUỐI NĂM"],
  "bao-nha": ["cry", "💸", "BA MẸ ĐẦU TƯ"],
  "keo-7h": ["sweat", "⏰", "TỚI ĐÂU RỒI?"],
  "pin": ["dead", "🪫", "PIN CÒN BAO NHIÊU"],
  "sap-nguon": ["dead", "🔌", "ĐANG SẬP NGUỒN"],
  "2h-sang": ["sweat", "🌙", "NÃO CHƯA CHỊU NGỦ"],
  "menu": ["sweat", "🧋", "ĐỌC MENU 15 PHÚT"],
  "luong-ve": ["cool", "💰", "TING TING!"],
  "group-chat": ["happy", "💬", "99+ TIN NHẮN"],
  "du-an-song-con": ["dead", "🗓️", "ĐỂ NĂM SAU"],
  "tiktok": ["happy", "📱", "LƯỚT THÊM 5 PHÚT"],
  "tut-mood": ["cry", "🌧️", "TỤT MOOD NGANG"],
  "sieu-nang-luc": ["cool", "⚡", "CHỌN SIÊU NĂNG LỰC"],
  "outfit": ["cool", "👗", "HÔM NAY MẶC GÌ"],
  "duoc-khen": ["sweat", "🌹", "ỦA KHEN THIỆT HẢ"],
  "huong-noi": ["happy", "🏠", "Ở NHÀ HAY RA ĐƯỜNG"],
  "chien-tranh-lanh": ["cry", "🧊", "EM ỔN MÀ"],
  "hen-ho": ["happy", "🍜", "CUỐI TUẦN ĐI ĐÂU"],
  "do-lan-dau": ["cool", "🏹", "DÍNH THÍNH"],
  "qua-tang": ["happy", "💝", "TẶNG GÌ GIỜ"],
  "an-gi": ["sweat", "🍲", "ĂN GÌ? GÌ CŨNG ĐƯỢC"],
  "nhan-tin": ["happy", "💌", "REP LẸ COI"],
  "red-flag": ["sweat", "🚩", "CỜ ĐỎ PHẤP PHỚI"],
  "ky-niem": ["sweat", "📅", "NAY NGÀY GÌ NHỚ KHÔNG"],
  "du-lich": ["cool", "🧳", "ĐI TRỐN THÔI"],
  "bua-giai": ["cry", "🥺", "HẾT GIẬN CHƯA"],
  "bao-gio-cuoi": ["dead", "💍", "BAO GIỜ CƯỚI?"],
  "mon-tet": ["happy", "🍱", "TỦ LẠNH CÒN ĐẦY"],
  "don-nha": ["sweat", "🧹", "DỌN TỚI BAO GIỜ"],
  "giao-thua": ["happy", "🎆", "3, 2, 1..."],
  "li-xi": ["cry", "🧧", "MẸ GIỮ HỘ CHO"],
  "mung-1": ["dead", "🛏️", "DẬY, CÓ KHÁCH!"],
  "khay-mut": ["happy", "🍬", "BỐC MIẾNG NỮA THÔI"],
  "het-tet": ["cry", "💼", "MAI ĐI LÀM LẠI"],
  "chuc-tet": ["sweat", "🫣", "HỌ HÀNG TỚI"],
  "nam-moi": ["cool", "✨", "MANIFEST NĂM MỚI"],
};

const PAPER = ["#ffd166", "#8ecae6", "#ffb4a2", "#b7e4c7", "#d9c2ff"];
const cache = new Map<string, string>();

/** Ảnh AI soạn kèm: mã tự mang nét mặt, đạo cụ và câu chữ, "meme~<mặt>~<đạo cụ>~<chữ>". Chữ không được có ký tự làm hỏng SVG. */
export const MADE = /^meme~(happy|cool|sweat|cry|dead)~(\p{Extended_Pictographic}[\p{Extended_Pictographic}\uFE0F\u200D]{0,6})~([\p{L}\p{N} ?!.,']{1,24})$/u;

/** Ghép mã ảnh từ lời AI, "" nếu không dùng được. */
export function makeMeme(mood: unknown, prop: unknown, caption: unknown): string {
  const text = typeof caption === "string" ? caption.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleUpperCase("vi") : "";
  const id = `meme~${String(mood)}~${typeof prop === "string" ? prop.trim() : ""}~${text}`;
  return MADE.test(id) ? id : "";
}

/** Ảnh SVG của một meme, "" nếu không có tên đó. */
export function memeUrl(name: string): string {
  const made = MADE.exec(name);
  const meme = made ? (made.slice(1) as [Mood, string, string]) : MEMES[name];
  if (!meme) return "";
  let url = cache.get(name);
  if (!url) {
    const [mood, prop, caption] = meme;
    const squeeze = caption.length > 17 ? ' textLength="600" lengthAdjust="spacingAndGlyphs"' : "";
    url = `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="280" viewBox="0 0 640 280"><rect width="640" height="280" fill="${PAPER[(made ? [...name].length : Object.keys(MEMES).indexOf(name)) % PAPER.length]}"/>`
      + `<text x="320" y="62" text-anchor="middle" font-family="system-ui, sans-serif" font-size="52" font-weight="900" fill="#fff" stroke="#1c1a19" stroke-width="10" paint-order="stroke"${squeeze}>${caption}</text>`
      + `<svg x="100" y="66" width="220" height="220" viewBox="0 0 100 100">${crabMarkup(mood, false)}</svg>`
      + `<text x="470" y="228" text-anchor="middle" font-size="130">${prop}</text></svg>`)}`;
    cache.set(name, url);
  }
  return url;
}
