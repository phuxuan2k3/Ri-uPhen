import { PersonAvatar } from "../../../core/web/Avatar.tsx";
import { ensureMe, meKey } from "../../../core/web/me.ts";
import { useCallback, useEffect, useState } from "react";
import { Link } from "wouter";
import { haptic } from "../../../core/web/feel.ts";
import { loadName, saveName } from "../../../core/web/name.ts";
import { PushToggle } from "../../../core/web/PushToggle.tsx";
import { enablePush, pushState } from "../../../core/web/push.ts";
import { ApiError, messageOf, request } from "../../../core/web/request.ts";
import { historyExtra, useScreens } from "../../../core/web/screens.ts";
import { copyText } from "../../../core/web/share.ts";
import { cleanText } from "../../../core/text.ts";
import { track } from "../../../core/web/track.ts";
import { LIMITS, span, vnLabel, type Answer, type PlanView } from "../shared.ts";
import { Board } from "./Board.tsx";
import { Final } from "./Final.tsx";
import { markSeen } from "./inbox.ts";
import { Pick, RollCall } from "./Owner.tsx";
import { ensureKey, forgetPlan, linkToken, loadKey, manageLink, rememberPlan } from "./store.ts";
import { VoteForm, Reasons, type Form } from "./Vote.tsx";

/** main tự đổi theo tình trạng kèo: bỏ phiếu, xem phiếu, đã chốt. Các màn còn lại mở từ nó. */
export type Screen = "main" | "edit" | "reason" | "pick" | "roll";

export function Plan({ id }: { id: string }) {
  const [plan, setPlan] = useState<PlanView | null>(null);
  const [form, setForm] = useState<Form>({ name: "", times: [], places: [] });
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState("");
  const screens = useScreens<Screen>(() => "main", () => setError(""));

  const refresh = useCallback(async () => {
    const token = linkToken();
    let next = await request<PlanView>("GET", `/plans/${id}`, { token: token || loadKey(id) });
    if (token) {
      // Máy này nhận quyền quản lý, rồi giấu mã khỏi thanh địa chỉ để lỡ chép địa chỉ gửi đi cũng không lộ
      if (next.owner && loadKey(id) !== token) rememberPlan({ id, token, title: next.title, createdAt: next.now });
      history.replaceState(history.state, "", location.pathname + location.search);
      if (!next.owner) next = await request<PlanView>("GET", `/plans/${id}`, { token: loadKey(id) });
      setError(next.owner ? "" : "Link quản lý không đúng, bạn đang xem như khách.");
    }
    if (next.owner) markSeen([id], next.now);
    setPlan(next);
    return next;
  }, [id]);
  const fillForm = (p: PlanView) => {
    const mine = p.votes.find((v) => v.id === p.me);
    const only = (list: unknown[]) => (list.length === 1 ? [0] : []); // chỉ có một lựa chọn thì chọn sẵn
    setForm({ name: mine?.name ?? loadName(), times: mine?.times.length ? mine.times : only(p.times), places: mine?.places.length ? mine.places : only(p.places) });
  };

  useEffect(() => {
    let active = true;
    refresh().then((p) => {
      if (!active) return;
      fillForm(p);
      if (p.owner && pushState() === "on") enablePush().catch(() => { /* vẫn còn cái chuông trong app */ }); // đã cho phép từ trước thì kèo mới tự được báo
    }, (err) => {
      if (!active) return;
      if (err instanceof ApiError && err.status === 404) forgetPlan(id);
      setError(messageOf(err));
    });
    // Tự cập nhật: khi quay lại trang, và mỗi 30 giây khi đang xem
    const check = () => { if (!document.hidden) refresh().catch(() => { /* lần sau thử lại */ }); };
    const timer = setInterval(check, 30_000);
    const opened = () => { if (linkToken()) location.reload(); }; // dán link quản lý ngay lúc đang xem kèo này
    document.addEventListener("visibilitychange", check);
    window.addEventListener("hashchange", opened);
    return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", check); window.removeEventListener("hashchange", opened); };
  }, [refresh]);
  useEffect(() => { window.scrollTo(0, 0); }, [screens.screen]);

  if (!plan) {
    return error
      ? <><h1>Chưa mở được kèo</h1><p className="mt-3 text-lg">{error}</p><Link data-track="plan-ru-tiep" href="/plan" className="btn-main mt-6">Rủ kèo của bạn</Link></>
      : <p role="status" className="text-lg">Đang mở kèo…</p>;
  }

  /** Gửi lên máy chủ, xong thì về màn chính của kèo. */
  async function send(path: string, data: object, token = loadKey(id)) {
    if (sending) return;
    setSending(true);
    setError("");
    try {
      const me = path === "vote" ? await ensureMe().then(meKey, () => undefined) : undefined;
      await request("PUT", `/plans/${id}/${path}`, { data: me ? { ...(data as object), me } : data, token });
      if (path === "vote") track("plan-da-tra-loi");
      haptic("success");
      await refresh();
      screens.returnTo("main", historyExtra("base") as number);
    } catch (err) {
      haptic("error");
      setError(messageOf(err));
      if (err instanceof ApiError && err.status === 409) refresh().catch(() => { /* đã có lời báo lỗi */ }); // kèo vừa chốt
    } finally { setSending(false); }
  }
  function vote(answer: Answer, reason?: string) {
    if (!loadName() && cleanText(form.name)) saveName(cleanText(form.name)); // lát rủ kèo khỏi nhập lại
    void send("vote", { ...form, answer, reason }, ensureKey(id));
  }

  const { decided, owner } = plan;
  const wanted = screens.screen;
  const screen: Screen | "vote" | "full" =
    owner && (wanted === "pick" || (wanted === "roll" && decided)) ? wanted
    : decided || wanted === "pick" || wanted === "roll" ? "main"
    : wanted === "reason" ? "reason"
    : wanted === "edit" || plan.me === null ? (plan.me === null && plan.votes.length >= LIMITS.people ? "full" : "vote")
    : "main";
  const vary = { plan, error, sending };

  return (
    <div key={screen} className={screens.motion === "back" ? "back" : wanted === "main" ? "" : "next"}>
      {screen === "pick" && <Pick {...vary} onSend={(choice) => send("decision", choice)} />}
      {screen === "roll" && <RollCall {...vary} onSend={(absent) => send("attendance", { absent })} />}
      {screen === "reason" && <Reasons {...vary} onPick={(reason) => vote("no", reason)} />}
      {(screen === "vote" || screen === "main" || screen === "full") && (
        <>
          <h1 className="break-words">{plan.title}</h1>
          {plan.hostPerson && <p className="mt-2"><PersonAvatar person={plan.hostPerson.id} name={plan.host} rev={plan.hostPerson.avatar} className="size-12" /></p>}
          {!decided && <p className="mt-1">{plan.host} rủ. Còn {span(plan.closeAt - plan.now)} nữa là chốt.<span className="block text-sm text-soft">Tự chốt lúc {vnLabel(plan.closeAt)}</span></p>}
        </>
      )}
      {screen === "full" && <p className="sheet mt-4">Kèo đủ {LIMITS.people} người rồi, bạn chậm chân mất.</p>}
      {screen === "vote" && (
        <VoteForm {...vary} form={form} onChange={(patch) => { setForm({ ...form, ...patch }); setError(""); }}
          onError={(message) => { haptic("error"); setError(message); }} onAnswer={(answer) => (answer === "no" ? screens.push("reason") : vote(answer))} />
      )}
      {screen === "main" && (decided
        ? <Final plan={plan} decided={decided} onOpen={screens.push} />
        : <Board plan={plan} onOpen={(to) => { if (to === "edit") fillForm(plan); screens.push(to); }} />)}
      {screen === "main" && <p role="alert" className="mt-2 text-red">{error}</p>}
      {screen === "main" && owner && (
        <section className="mt-6">
          <PushToggle label="Báo về máy khi tụi nó trả lời" iphone="iPhone chỉ báo được khi mở từ màn hình chính: bấm Chia sẻ, chọn Thêm vào MH chính, mở Rieuphen từ đó rồi tạo kèo ở đó." />
          <p className="mt-3 text-sm text-soft">Máy này tự nhớ kèo của bạn. Muốn chốt từ máy khác thì chép link quản lý, đừng gửi link đó cho tụi nó.</p>
          <button data-track="plan-link-quan-ly" className="link" onClick={async () => setCopied((await copyText(manageLink(id))) ? "Đã chép link quản lý." : "Chưa chép được link quản lý.")}>Chép link quản lý</button>
          <p role="status">{copied}</p>
        </section>
      )}
    </div>
  );
}
