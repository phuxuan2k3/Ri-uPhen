import { crabMarkup, type Mood } from "./crab.ts";
import { useNoel } from "./theme.ts";

export function Crab({ mood = "happy" }: { mood?: Mood }) {
  return <svg viewBox="0 0 100 100" aria-hidden className="size-full" dangerouslySetInnerHTML={{ __html: crabMarkup(mood, useNoel()) }} />;
}

export const Shuffle = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 11a8 8 0 0 0-14.5-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14.5 4l1.5-2M20 20v-5h-5" />
  </svg>
);
export const Camera = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" />
  </svg>
);
/** Hai ngôi sao lấp lánh, dấu hiệu chỗ có AI. */
export const Sparkles = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="size-full" fill="currentColor">
    <path className="ai-star" d="M10 3.5c.9 4.6 2.9 6.6 7.500 7.500-4.600.9-6.600 2.900-7.500 7.500-.9-4.600-2.900-6.600-7.500-7.500 4.600-.9 6.600-2.900 7.500-7.500z" />
    <path className="ai-star" d="M18.500 14.500c.4 2.100 1.400 3.100 3.500 3.500-2.100.4-3.100 1.400-3.500 3.500-.4-2.100-1.400-3.100-3.500-3.500 2.100-.4 3.100-1.400 3.500-3.500z" />
  </svg>
);
