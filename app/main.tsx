import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "@fontsource/itim/400.css";
import "./styles.css";
import { lazy, Suspense, useLayoutEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { Link, Route, Switch, useLocation } from "wouter";
import { Home } from "./Home.tsx";
import { Closed, Switches } from "./Maintenance.tsx";
import { useOffApps } from "./maintenance.ts";
import { NoelButton } from "./NoelButton.tsx";
import { Privacy } from "./Privacy.tsx";
import { Snow } from "./Snow.tsx";
import { BellButton } from "./BellButton.tsx";
import { Notifications } from "./Notifications.tsx";
import { BugButton } from "../features/bug/web/BugButton.tsx";
import { FEATURES } from "./features.ts";
import { enableTapHaptics } from "../core/web/feel.ts";
import { lastMotion, trackHistory } from "../core/web/screens.ts";
import { enableSwipeBack } from "../core/web/swipe.ts";
import { startTracking, trackPath } from "../core/web/track.ts";

// Trang của chủ app, không có link nào tới. Tải riêng để người dùng thường khỏi phải tải.
const Soi = lazy(() => import("../features/insight/web/Soi.tsx"));

function App() {
  const [path] = useLocation();
  // Lần tải đầu, hoặc trình duyệt đã tự làm hiệu ứng vuốt, thì hiện ngay
  const motion = useMemo(() => ({ next: FEATURES.some((f) => f.path === path) ? "launch" : "enter", back: "back", "": "" })[lastMotion()], [path]);
  useLayoutEffect(() => { window.scrollTo(0, 0); trackPath(path); }, [path]); // giữ ngoặc nhọn: Chrome mới trả về Promise
  const own = FEATURES.find((f) => f.routes.some(([at]) => at.split("/")[1] === path.split("/")[1]));
  const app = own ?? FEATURES[0]; // app đang mở
  const [off, setOff] = useOffApps(path);
  const down = !!own?.insight && off.includes(own.insight.id);
  const fill = !down && (typeof app.fill === "function" ? app.fill(path) : !!app.fill);
  return (
    <>
    <Snow />
    <div className={`page mx-auto flex max-w-xl flex-col ${fill ? "fixed inset-x-0 top-(--view-top,0px) h-(--view-height,100dvh)" : "relative min-h-dvh"}`}>
      {/* Luôn ghim trên cùng. Ở màn hình chính chỉ có thanh điều chỉnh và không chiếm chỗ. */}
      <header className={`sticky top-0 z-10 -mx-4 flex px-4 ${path === "/" ? "h-0 items-start justify-end" : "items-center justify-between bg-paper py-2"}`}>
        {path !== "/" && (
          <Link href={app.path} data-track="ten-app" className="inline-flex min-h-11 items-center gap-2 font-bold text-2xl text-ink">
            <span className="app-icon size-8 bg-icon p-0.5"><app.Icon /></span><span className="max-[359px]:sr-only">{app.name}</span>
          </Link>
        )}
        {/* Thanh điều chỉnh: thêm nút mới vào đây */}
        <div className={`flex rounded-xl bg-tint ${path === "/" ? "mt-2" : ""}`}>
          <BellButton />
          <BugButton />
          <NoelButton />
          {path !== "/" && (
            <Link href="/" data-track="ve-nha" aria-label="Về màn hình chính" className="press grid h-11 w-10 place-items-center">
              <svg viewBox="0 0 24 24" aria-hidden className="size-6 text-ink" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-5.500h4V20" />
              </svg>
            </Link>
          )}
        </div>
      </header>
      <main key={path} className={`${motion} flex-1 ${fill ? "min-h-0 touch-pan-y touch-pinch-zoom" : "pb-10"}`}>
        {down ? <Closed app={app} /> : <Switch>
          <Route path="/"><Home off={off} /></Route>
          {FEATURES.flatMap((f) => f.routes).map(([at, screen]) => <Route key={at} path={at}>{(params) => screen(params as Record<string, string>)}</Route>)}
          <Route path="/notifications"><Notifications /></Route>
          <Route path="/privacy"><Privacy /></Route>
          <Route path="/admin"><Suspense><Soi features={FEATURES} tools={(token) => <Switches apps={FEATURES.filter((f) => !f.hidden)} off={off} token={token} onChange={setOff} />} /></Suspense></Route>
          <Route>
            <h1>Không có trang này</h1>
            <Link href="/" className="btn-main mt-6">Về màn hình chính</Link>
          </Route>
        </Switch>}
      </main>
      {!fill && (
        <footer className="border-t border-line py-4 text-sm text-soft">
          {app.footer} <Link href="/privacy" data-track="rieng-tu" className="link">Dữ liệu và quyền riêng tư</Link>
        </footer>
      )}
    </div>
    </>
  );
}

startTracking(FEATURES);
trackHistory();
enableTapHaptics();
// Có tín hiệu báo mà app đang mở: các hộp tin coi như vừa quay lại app, xem tin ngay
navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data === "push") document.dispatchEvent(new Event("visibilitychange")); });
enableSwipeBack();
for (const feature of FEATURES) feature.start?.();
createRoot(document.getElementById("root")!).render(<App />);
