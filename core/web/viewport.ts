import { useEffect } from "react";

/** Cho màn chiếm trọn chiều cao (WebFeature.fill) co lại theo phần còn thấy, để bàn phím không che ô nhập. */
export function useViewHeight() {
  useEffect(() => {
    const view = window.visualViewport, root = document.documentElement.style;
    if (!view) return;
    const fit = () => {
      if (view.scale > 1.01) return; // đang phóng to để đọc thì đừng co
      root.setProperty("--view-height", `${view.height}px`);
      root.setProperty("--view-top", `${view.offsetTop}px`); // iPhone đẩy cả trang lên khi mở bàn phím
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
      root.removeProperty("--view-height");
      root.removeProperty("--view-top");
    };
  }, []);
}
