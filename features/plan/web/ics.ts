/** Thoát ký tự theo RFC 5545. */
const escape = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");

/** Mỗi dòng tối đa 75 byte, phần dư xuống dòng và thụt một dấu cách. Không cắt giữa một chữ có dấu. */
function fold(line: string): string {
  let out = "", bytes = 0;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    if (bytes + size > 75) { out += "\r\n "; bytes = 1; }
    out += ch;
    bytes += size;
  }
  return out;
}
const stamp = (at: number) => new Date(at).toISOString().replace(/[-:]|\.\d+/g, ""); // giờ UTC, lịch của máy tự đổi

/** File lịch của kèo, dài 2 tiếng. */
export function calendarFile(event: { id: string; title: string; place: string | null; at: number; now: number }): string {
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RieuPhen//Chot keo//VI", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${event.id}@rieuphen`, `DTSTAMP:${stamp(event.now)}`, `DTSTART:${stamp(event.at)}`, `DTEND:${stamp(event.at + 7_200_000)}`,
    `SUMMARY:${escape(event.title)}`, ...(event.place ? [`LOCATION:${escape(event.place)}`] : []),
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
}
