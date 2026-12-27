import { useEffect } from "react";

/** Cho màn chiếm trọn chiều cao (WebFeature.fill) co lại theo phần còn thấy, để bàn phím không che ô nhập. */
export function useViewHeight() {
  useEffect(() => {
    const view = window.visualViewport, root = document.documentElement.style;
    if (!view) return;
    const fit = () => {
      if (view.scale > 1.01) return; // đang phóng to để đọc thì đừng co
      root.setProperty("--view-height", `${view.height}px`);
      // iPhone đẩy cả trang lên khi mở bàn phím. Không có bàn phím thì đừng chạy theo, kẻo kéo tay là cả màn nhảy
      const typing = document.activeElement?.matches("input:not([type=file]), textarea") ?? false;
      root.setProperty("--view-top", `${typing ? Math.max(0, view.offsetTop) : 0}px`);
      // Hết gõ mà trang còn bị đẩy lên thì kéo về, không thì iPhone nhận cú chạm lệch khỏi chỗ đang thấy
      if (!typing && window.scrollY) window.scrollTo(0, 0);
    };
    // Kéo ở chỗ không cuộn được thì iPhone kéo cả trang: chặn lại, chỉ khung cuộn được mới nhận
    const hold = (e: TouchEvent) => {
      if (e.touches.length > 1 || !e.cancelable) return;
      for (let el = e.target as Element | null; el && el !== document.body; el = el.parentElement) {
        if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return;
      }
      e.preventDefault();
    };
    document.addEventListener("touchmove", hold, { passive: false });
    document.documentElement.dataset.locked = ""; // trang bị khóa thì app tự lo cả cử chỉ vuốt từ mép
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    window.addEventListener("focus", fit); // vừa chọn ảnh xong quay lại
    document.addEventListener("focusin", fit);
    document.addEventListener("focusout", fit);
    return () => {
      document.removeEventListener("touchmove", hold);
      delete document.documentElement.dataset.locked;
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
      window.removeEventListener("focus", fit);
      document.removeEventListener("focusin", fit);
      document.removeEventListener("focusout", fit);
      root.removeProperty("--view-height");
      root.removeProperty("--view-top");
    };
  }, []);
}
