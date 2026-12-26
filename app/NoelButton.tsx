import { setNoel, useNoel } from "../core/web/theme.ts";

/** Bật tắt Giáng sinh. Tắt thì cây thông lộn ngược xuống rồi bị gạch chéo. */
export function NoelButton() {
  const on = useNoel();
  return (
    <button role="switch" data-track="noel" aria-checked={on} aria-label="Giáng sinh" className="press grid h-11 w-10 place-items-center" onClick={() => setNoel(!on)}>
      <svg viewBox="0 0 24 24" aria-hidden className={`tree size-7 ${on ? "" : "tree-off"}`}>
        <g className="tree-body">
          <path d="M10.7 18h2.6v3.5h-2.6z" fill="#a8693f" />
          <path d="M12 3.5 16.5 9h-2l4 5h-2.3l3.3 4.5h-15L7.8 14H5.5l4-5h-2z" fill="var(--color-green)" stroke="var(--color-green)" strokeWidth="1" strokeLinejoin="round" />
          <circle cx="12" cy="3.5" r="1.8" fill="#ffc83d" />
          <circle cx="10.5" cy="12" r="1" fill="#ff5a4f" /><circle cx="13.8" cy="15.5" r="1" fill="#ffc83d" />
        </g>
        {/* Nét dưới cùng màu nền để dấu gạch tách khỏi cây */}
        <path className="tree-slash" pathLength={1} d="M4 4 20 20" stroke="var(--color-tint)" strokeWidth="5" />
        <path className="tree-slash" pathLength={1} d="M4 4 20 20" stroke="var(--color-red)" strokeWidth="2.4" />
      </svg>
    </button>
  );
}
