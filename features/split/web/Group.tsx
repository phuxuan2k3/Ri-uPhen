import { Faces } from "./Faces.tsx";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Crab } from "../../../core/web/icons.tsx";
import { haptic } from "../../../core/web/feel.ts";
import { ApiError, messageOf, request } from "../../../core/web/request.ts";
import { useScreens } from "../../../core/web/screens.ts";
import { PushToggle } from "../../../core/web/PushToggle.tsx";
import { enablePush, pushState } from "../../../core/web/push.ts";
import { copyText, shareNative } from "../../../core/web/share.ts";
import { track } from "../../../core/web/track.ts";
import { nagLine } from "../content/lines.ts";
import { LIMITS, money, totalOf, type Expense, type Group as GroupInfo, type Transfer } from "../shared.ts";
import { readHash, toHash, type Account } from "./account.ts";
import { AccountForm } from "./AccountForm.tsx";
import { ExpenseForm } from "./ExpenseForm.tsx";
import { GroupForm } from "./GroupForm.tsx";
import { MyPart } from "./MyPart.tsx";
import { QrDesk } from "./QrCard.tsx";
import { forgetGroup, knownGroup, rememberGroup, saveMyAccount, type Known } from "./store.ts";
import { Summary } from "./Summary.tsx";

/** Các màn trong trang nhóm. "" là màn chính. */
type Screen = "" | "group" | "account" | "ticket" | "qr" | `expense:${number}`;

export function Group({ id }: { id: string }) {
  const [, go] = useLocation();
  const [group, setGroup] = useState<GroupInfo | null>(null);
  const [known, setKnown] = useState<Known>(() => knownGroup(id) ?? { id, title: "", at: 0, accounts: {} });
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const { screen, motion, push } = useScreens<Screen>(() => "", () => { setError(""); setNote(""); });
  const busy = useRef(false); // đang mở form thì khoan tải bản mới
  busy.current = screen.startsWith("expense") || screen === "group";
  const place = useRef(0); // chỗ đang cuộn tới ở màn chính, để lùi về đúng chỗ cũ
  const open = (next: Screen) => { place.current = scrollY; setError(""); setNote(""); push(next); };
  useLayoutEffect(() => { window.scrollTo(0, screen ? 0 : place.current); }, [screen]);
  const { token, me } = known;
  const remember = useCallback((patch: Partial<Known>) => setKnown(rememberGroup(id, patch)), [id]);

  const refresh = useCallback(async () => {
    try {
      const first = !knownGroup(id);
      const fresh = await request<GroupInfo>("GET", `/split/groups/${id}${first && !readHash(location.hash).token ? "?first=1" : ""}`); // mở bằng link sửa là máy người tạo, không đếm
      setGroup(fresh);
      setError("");
      const from = readHash(location.hash), old = knownGroup(id);
      const accounts = { ...old?.accounts, ...from.accounts };
      if (old?.me && old.accounts[old.me]) accounts[old.me] = old.accounts[old.me]!; // số của mình thì tin máy mình, không tin link
      remember({
        title: fresh.title, accounts,
        ...(from.token && { token: from.token }),
        // Phần sau # khác những gì máy này biết: đó là link người khác gửi, không phải do mình tự ghi lên thanh địa chỉ
        ...((first || (Object.keys(from.accounts).length && toHash(from.accounts) !== toHash(old?.accounts ?? {}))) && { shared: toHash(from.accounts) }),
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) { forgetGroup(id); setGroup(null); }
      setError(messageOf(err));
    }
  }, [id, remember]);
  // Tự cập nhật khi quay lại trang, và mỗi 30 giây khi đang xem
  useEffect(() => {
    void refresh();
    const check = () => { if (!document.hidden && !busy.current) void refresh(); };
    const timer = setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    // Mở link mới của cùng nhóm ngay trong thẻ này: trình duyệt chỉ đổi phần sau #, không tải trang, và mục lịch sử mới
    // chưa có thông tin màn nào nên lùi về sẽ đứng im. Tải lại cho sạch.
    const relink = () => { if (history.state?.screen === undefined) location.reload(); };
    addEventListener("hashchange", relink);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", check); removeEventListener("hashchange", relink); };
  }, [refresh]);

  // Đã cho phép từ trước thì nhóm mới tự được báo
  useEffect(() => { if (token && pushState() === "on") enablePush().catch(() => { /* vẫn còn cái chuông trong app */ }); }, [id, token]);

  // Thanh địa chỉ luôn là link gửi được cho nhóm: có số tài khoản, không bao giờ có mã quản lý
  const hash = toHash(known.accounts);
  useEffect(() => {
    if (group && location.hash !== hash) history.replaceState(history.state, "", location.pathname + location.search + hash);
  }, [group, hash, screen]);

  if (!group) {
    return error
      ? <><h1>Chưa mở được nhóm</h1><p className="mt-3 text-lg">{error}</p><Link data-track="split-tao-tu-loi" href="/split" className="btn-main mt-6">Tạo nhóm mới</Link></>
      : <p role="status" className="text-lg">Đang mở nhóm…</p>;
  }

  const { title, members, expenses, transfers } = group;
  const nameOf = (member: string) => members.find((m) => m.id === member)?.name ?? "Ai đó";
  const waiting = transfers.filter((t) => !t.paid);
  const total = totalOf(expenses);
  const link = `${location.origin}/split/${id}${hash}`;
  const back = () => history.back();

  async function save(patch: Partial<Pick<GroupInfo, "title" | "members" | "expenses">>) {
    try {
      setGroup(await request<GroupInfo>("PUT", `/split/groups/${id}`, { token, data: { version: group!.version, title, members, expenses, ...patch } }));
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 409) throw err; // để form tự báo
      // Máy khác vừa sửa nên thứ tự khoản có thể đã đổi: về màn chính coi bản mới, đừng lưu đè nhầm khoản
      await refresh();
      back();
      setTimeout(() => setError(err.problem.message), 200); // sau khi lùi màn, vì lùi là xóa lời báo cũ
      return;
    }
    haptic("success");
    if (patch.expenses) track("split-ghi-xong");
    if (patch.title) remember({ title: patch.title });
    back();
  }
  const saveExpense = (index: number, expense: Expense | null) =>
    save({ expenses: expense ? (expenses[index] ? expenses.with(index, expense) : [...expenses, expense]) : expenses.toSpliced(index, 1) });

  async function mark(transfer: Transfer, paid: boolean) {
    setError("");
    try {
      setGroup(await request<GroupInfo>(paid ? "PUT" : "DELETE", `/split/groups/${id}/paid/${transfer.id}`, { token }));
      haptic(paid ? "success" : "tap");
    } catch (err) {
      haptic("error");
      await refresh();
      setError(messageOf(err));
    }
  }

  async function send() {
    // Chỉ gửi đúng cái link: tên cuộc vui đã có trong thẻ xem trước
    const sent = await shareNative({ url: link }), ok = sent || (await copyText(link));
    haptic(ok ? "success" : "error");
    setNote(sent ? "" : ok ? "Đã chép link, dán vào nhóm đi." : "Chưa chép được, bạn chép link trên thanh địa chỉ nhé.");
    if (ok) remember({ shared: hash });
  }

  // ----- Các màn phụ -----
  const [kind, arg = ""] = screen.split(":") as [string, string?];
  if (kind === "expense" && token) {
    const index = Number(arg);
    return (
      <div key={screen} className={motion}>
        <ExpenseForm members={members} initial={expenses[index]} payer={expenses.at(-1)?.payer ?? me ?? members[0]!.id} onSave={(expense) => saveExpense(index, expense)} />
      </div>
    );
  }
  if (kind === "group" && token) {
    return (
      <div key={screen} className={motion}>
        <h1>Sửa nhóm</h1>
        <p className="mt-1 text-lg">Người mới thêm chưa bị tính vào các khoản cũ.</p>
        <GroupForm title={title} members={members} button="Lưu nhóm" onSave={(nextTitle, next) => save({ title: nextTitle, members: next })} />
      </div>
    );
  }
  if (kind === "account" && me) {
    return (
      <div key={screen} className={motion}>
        <AccountForm initial={known.accounts[me]} onSave={(account: Account) => {
          saveMyAccount(account);
          remember({ accounts: { ...known.accounts, [me]: account } });
          back();
        }} />
      </div>
    );
  }
  if (kind === "qr" && me && known.accounts[me] && waiting.some((t) => t.to === me)) {
    return <div key={screen} className={motion}><QrDesk account={known.accounts[me]} transfers={waiting.filter((t) => t.to === me)} nameOf={nameOf} /></div>;
  }
  if (kind === "ticket" && expenses.length) return <div key={screen} className={motion}><Summary group={group} /></div>;

  // ----- Màn chính -----
  const myPart = expenses.length > 0 && (
    <MyPart group={group} known={known} onPick={(member) => remember({ me: member })} onPaid={(t) => mark(t, true)}
      onAccount={() => open("account")} onQr={() => open("qr")} />
  );
  const owedToMe = waiting.some((t) => t.to === me);
  const first = waiting[0];

  return (
    <div key="main" className={motion === "back" ? "back" : ""}>
      <h1 className="break-words">{title}</h1>
      <p className="mt-1 text-lg">{members.length} người{total > 0 && <>, hết <b className="font-semibold">{money(total)}</b></>}</p>
      <Faces group={id} members={members} me={me} />

      {!token && !expenses.length && <p className="sheet mt-4">Chưa có khoản nào. Đợi người tạo nhóm ghi sổ đã.</p>}
      {!token && myPart}

      {expenses.length > 0 && !token && transferList()}
      {(expenses.length > 0 || token) && <h2 className="mt-8">Khoản chi</h2>}
      {expenses.length > 0 && (
        <ul className="sheet mt-2 divide-y divide-line py-1">
          {expenses.map((e, i) => {
            const row = (
              <>
                <span className="min-w-0 break-words">
                  <span className="block font-semibold">{e.label || `Khoản ${i + 1}`}</span>
                  <span className="text-sm text-soft">{nameOf(e.payer)} trả, chia {e.among.length === members.length ? "cả nhóm" : e.among.length === 1 ? nameOf(e.among[0]!) : `${e.among.length} người`}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{money(e.amount)}</span>
              </>
            );
            const shape = "flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left";
            return <li key={i}>{token ? <button data-track="split-sua-khoan" className={`press ${shape}`} onClick={() => open(`expense:${i}`)}>{row}</button> : <div className={shape}>{row}</div>}</li>;
          })}
        </ul>
      )}
      {token && !expenses.length && (
        <div className="sheet mt-2 flex items-center gap-3">
          <span className="size-16 shrink-0"><Crab /></span>
          <p>Ai trả gì ghi vô đây. Gõ 150 là cua hiểu 150 nghìn.</p>
        </div>
      )}
      {token && expenses.length < LIMITS.expenses && (
        <button data-track="split-them-khoan" className={`${expenses.length ? "btn-line" : "btn-main"} mt-3 w-full`} onClick={() => open(`expense:${expenses.length}`)}>Thêm khoản</button>
      )}
      {token && expenses.length > 0 && <>{transferList()}{myPart}</>}
      {token && expenses.length > 0 && <PushToggle label="Báo về máy khi có người chuyển tiền" iphone="iPhone chỉ báo được khi mở từ màn hình chính: bấm Chia sẻ, chọn Thêm vào MH chính, mở Rieuphen từ đó rồi tạo nhóm ở đó." />}

      {expenses.length > 0 && <button data-track="split-tong-ket" className="link mt-4" onClick={() => open("ticket")}>Xem phiếu tổng kết</button>}
      {token && (
        <details className="sheet mt-4">
          <summary data-track="split-tuy-chon" className="flex min-h-11 cursor-pointer items-center font-semibold text-ink">Tùy chọn khác</summary>
          <p className="mt-2">Chỉ máy này sửa được nhóm. Muốn sửa ở máy khác thì chép link sửa, và đừng gửi link đó vào nhóm.</p>
          <div className="mt-2 flex flex-wrap gap-x-5">
            <button data-track="split-sua-nhom" className="link" onClick={() => open("group")}>Sửa tên, thêm người</button>
            <button data-track="split-link-sua" className="link" onClick={async () => setNote((await copyText(`${location.origin}/split/${id}#sua=${token}`)) ? "Đã chép link sửa. Giữ cho riêng bạn." : "Chưa chép được link sửa.")}>Chép link sửa</button>
            {!confirming && <button data-track="split-xoa" className="link text-red" onClick={() => setConfirming(true)}>Xóa nhóm</button>}
          </div>
          {confirming && (
            <div className="mt-3">
              <p>Xóa cả nhóm lẫn sổ nợ? Không khôi phục được đâu.</p>
              <div className="mt-3 flex gap-3">
                <button className="btn bg-danger text-white" onClick={async () => {
                  try {
                    await request("DELETE", `/split/groups/${id}`, { token });
                    forgetGroup(id);
                    go("/split", { replace: true });
                  } catch (err) { setError(messageOf(err)); }
                }}>Xóa luôn</button>
                <button className="btn-line" onClick={() => setConfirming(false)}>Giữ lại</button>
              </div>
            </div>
          )}
        </details>
      )}

      {expenses.length > 0 && (token || owedToMe)
        ? (
          <div className="bottom-bar sticky bottom-0 -mx-4 mt-5 border-t border-line bg-paper px-4 pt-3">
            <p role="alert" className="text-red">{error}</p>
            <p role="status">{note}</p>
            <button data-track="split-gui" className="btn-main w-full" onClick={send}>{first && known.shared === hash ? "Nhắc khéo" : "Gửi link vào nhóm"}</button>
          </div>
        )
        : <><p role="alert" className="mt-3 text-red">{error}</p><p role="status">{note}</p></>}
    </div>
  );

  /** Ai chuyển ai. Người tạo bấm được vào từng dòng để đánh dấu hoặc bỏ dấu. */
  function transferList() {
    return (
      <section>
        <h2 className="mt-8">Ai chuyển ai</h2>
        {expenses.length > 0 && (
          <div className="mt-2 flex items-center gap-3">
            <span className="size-14 shrink-0"><Crab mood={first ? "sweat" : "cool"} /></span>
            <p className="min-w-0 rounded-xl bg-tint px-3 py-2 break-words">{first ? nagLine(nameOf(first.from), nameOf(first.to)) : transfers.length ? "Sạch nợ! Mai đi tiếp được rồi." : "Huề cả làng, khỏi ai chuyển ai."}</p>
          </div>
        )}
        {transfers.length > 0 && (
          <ul className="sheet mt-3 divide-y divide-line py-1">
            {transfers.map((t) => {
              const state = t.paid ? "Chuyển rồi" : "Chưa chuyển";
              return (
                <li key={t.id} className="flex min-h-14 items-center justify-between gap-3 py-2">
                  <span className="min-w-0 break-words">
                    <b className="font-semibold">{nameOf(t.from)}</b> chuyển <b className="font-semibold">{nameOf(t.to)}</b>
                    <span className="block font-semibold tabular-nums">{money(t.amount)}</span>
                  </span>
                  {token
                    ? <button data-track="split-doi-trang-thai" aria-pressed={t.paid} aria-label={`${nameOf(t.from)} chuyển ${nameOf(t.to)}: ${state}`} onClick={() => mark(t, !t.paid)}
                        className={`press min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold ${t.paid ? "bg-good text-green" : "border-2 border-line"}`}>{state}</button>
                    : <span className={`shrink-0 text-sm font-semibold ${t.paid ? "rounded-xl bg-good px-3 py-1 text-green" : "text-soft"}`}>{state}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }
}
