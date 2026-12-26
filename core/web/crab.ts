/** Con cua RiêuPhen, vẽ bằng SVG để dùng chung cho giao diện và phiếu ảnh. */
export type Mood = "happy" | "cool" | "sweat" | "cry" | "dead";
/** Vẻ mặt theo mức điểm, từ trọn điểm (0) xuống bét (4). */
export const MOODS: Mood[] = ["cool", "happy", "sweat", "cry", "dead"];

const INK = "#2a2140", SHELL = "#ff7a59";
const line = (d: string, width = 3.5) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const drop = (x: number, y: number) => `<path d="M${x} ${y}q5 7 0 10q-5-3 0-10z" fill="#58b7ff"/>`;
const pupils = `<circle cx="43.5" cy="32.5" r="3.2" fill="${INK}"/><circle cx="56.5" cy="32.5" r="3.2" fill="${INK}"/>`;

const FACE: Record<Mood, string> = {
  happy: pupils + line("M40 62q10 11 20 0"),
  cool: `<path d="M32 27h36l-2 9q-7 5-13 0l-2-4h-2l-2 4q-6 5-13 0z" fill="${INK}"/>${line("M36 30l5 0", 2).replace(INK, "#fff")}${line("M42 63q10 8 18-3")}`,
  sweat: pupils + line("M40 66q4-5 7 0t7 0 6 0") + drop(72, 42),
  cry: pupils + line("M41 69q9-10 18 0") + drop(38, 40) + drop(62, 40),
  dead: line("M39 29l6 6M45 29l-6 6M55 29l6 6M61 29l-6 6", 2.6) + line("M42 65h16") + `<path d="M51 65v6q3 4 6 0v-6z" fill="#ff5f7e"/>`,
};

export function crabMarkup(mood: Mood, noel: boolean): string {
  const claw = (cls: string, arm: string, tip: string) =>
    `<g class="${cls}"><path d="${arm}" fill="none" stroke="${SHELL}" stroke-width="6" stroke-linecap="round"/><path d="${tip}" fill="${SHELL}"/></g>`;
  const hat = `<path d="M33 25Q40 5 62 9 72 12 71 21 65 16 62 17 66 21 66 25z" fill="#ff4b4f"/><rect x="30" y="20" width="40" height="7" rx="3.5" fill="#fff"/><circle cx="71" cy="22" r="4.5" fill="#fff"/>`;
  const body = `<path d="M29 66 17 72M31 73 21 82M71 66 83 72M69 73 79 82M42 44V33M58 44V33" fill="none" stroke="${SHELL}" stroke-width="5" stroke-linecap="round"/>`
    + claw("claw-left", "M31 56Q17 52 19 38", "M20 40a12 12 0 1 1 9-19l-9 6 11 0a12 12 0 0 1-11 13z")
    + claw("claw-right", "M69 56Q83 52 81 38", "M80 40a12 12 0 1 0-9-19l9 6-11 0a12 12 0 0 0 11 13z")
    + `<ellipse cx="50" cy="62" rx="25" ry="19" fill="${SHELL}"/><circle cx="42" cy="32" r="7" fill="#fff"/><circle cx="58" cy="32" r="7" fill="#fff"/>`
    + `<circle cx="33" cy="61" r="3" fill="#ffc2b0"/><circle cx="67" cy="61" r="3" fill="#ffc2b0"/>${FACE[mood]}${noel ? hat : ""}`;
  return mood === "dead" ? `<g transform="rotate(180 50 52)">${body}</g>` : body; // bét thì lăn ngửa
}
