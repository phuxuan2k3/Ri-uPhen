import { useEffect, useRef, useState } from "react";
import { trackBack, trackPart } from "./track.ts";

/**
 * Mỗi màn (từng câu, màn sửa, danh sách) là một mục trong lịch sử trình duyệt,
 * nên vuốt về, nút Back của Android và nút "Quay lại" đều lùi đúng một màn.
 */
interface Entry { idx?: number; screen?: unknown; base?: number; [extra: string]: unknown }
const entry = (): Entry => (history.state as Entry | null) ?? {};
const index = () => entry().idx ?? 0;
export const canGoBack = () => index() > 0;

export type Motion = "next" | "back" | "";
let arrival: Motion = "";
let tidying = false; // collapse() đang tự lùi, không phải người dùng bấm lùi
/** Cách vừa tới màn hiện tại: "" là trình duyệt đã tự làm hiệu ứng vuốt, khỏi làm thêm. */
export const lastMotion = () => arrival;

/** Đánh số từng mục lịch sử để biết còn lùi được không. Gọi một lần trước khi vẽ app. */
export function trackHistory() {
  const push = history.pushState.bind(history), replace = history.replaceState.bind(history);
  let last = index();
  history.replaceState = (state, title, url) => replace({ ...state, idx: index() }, title, url);
  history.pushState = (state, title, url) => {
    arrival = "next";
    // Bấm link tới đúng trang đang đứng thì không thêm mục, kẻo vuốt về mà như không có gì
    if (url != null && new URL(url, location.href).href === location.href) return history.replaceState(state, title, url);
    push({ ...state, idx: index() + 1 }, title, url);
    last = index();
  };
  if (entry().idx === undefined) history.replaceState(history.state, "");
  addEventListener("popstate", (e) => {
    arrival = (e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition ? "" : "back";
    if (index() < last && !tidying) trackBack();
    last = index();
  }, true);
}

export function useScreens<T>(initial: () => T, onPop: () => void) {
  const [view, setView] = useState(() => ({ screen: (entry().screen as T | undefined) ?? initial(), motion: "next" as Motion }));
  const muted = useRef(false);
  const popped = useRef(onPop);
  popped.current = onPop;

  useEffect(() => {
    history.replaceState({ ...entry(), screen: view.screen, base: entry().base ?? index() }, "");
    const listen = () => {
      const { screen } = entry();
      if (muted.current || screen === undefined) return;
      popped.current();
      setView({ screen: screen as T, motion: lastMotion() });
    };
    addEventListener("popstate", listen);
    return () => removeEventListener("popstate", listen);
  }, []);

  useEffect(() => trackPart(typeof view.screen === "string" ? view.screen.split(":")[0] : view.screen), [view.screen]);

  const base = () => entry().base ?? index();
  return {
    ...view,
    /** Còn màn trước trong chính trang này. */
    hasPrevious: () => index() > base(),
    push(screen: T, extra: object = {}) {
      history.pushState({ ...entry(), ...extra, screen }, "");
      setView({ screen, motion: "next" });
    },
    replace(screen: T, motion: Motion = "next") {
      history.replaceState({ ...entry(), screen }, "");
      setView({ screen, motion });
    },
    /** Lùi thẳng về màn đã mở ở mục lịch sử số idx. */
    returnTo(screen: T, idx: number) {
      setView({ screen, motion: "back" });
      if (idx < index()) history.go(idx - index());
    },
    /** Xong việc: bỏ hết các màn đã đi qua, để vuốt về không phải đi ngược từng câu. */
    collapse() {
      return new Promise<void>((done) => {
        const steps = index() - base();
        if (steps <= 0) return done();
        muted.current = tidying = true;
        addEventListener("popstate", () => { tidying = false; done(); }, { once: true });
        history.go(-steps);
      });
    },
  };
}
export const historyIndex = index;
export const historyExtra = (key: string) => entry()[key];
