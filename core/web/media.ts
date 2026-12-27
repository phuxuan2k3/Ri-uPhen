import { useEffect, useState } from "react";

export const base64 = (blob: Blob) => new Promise<string>((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done((reader.result as string).split(",")[1]!);
  reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(blob);
});

export function useObjectUrl(blob: Blob | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) return setUrl("");
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}
