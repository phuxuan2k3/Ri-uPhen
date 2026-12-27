import { PUBLIC_ROOM } from "../shared.ts";
import { inbox } from "./inbox.ts";

export const useNotices = () => inbox.useNotices((i) => ({ track: "chat-tin", href: i.room === PUBLIC_ROOM ? "/chat" : `/chat/${i.room}`, text: `${i.name} nhắc bạn ở ${i.roomName ?? "Phòng chung"}` }));
