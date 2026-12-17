import {plural} from "@/app/_lib/ui/text";

// Knjiga žalbi (KNJIGA_ZALBI_PLAN.md): what a complaint's state is, how the lists sort and what the Zajednica row and
// the admin's counts say. Framework free, so it is unit tested and the server and the screens share it.

export const TITLE_MAX = 60;
export const TEXT_MAX = 1000;
// how many of a player's complaints may be open at once
export const MAX_OPEN = 5;

export const TITLE_MISSING = "Upiši naslov žalbe.";
export const TITLE_TOO_LONG = `Naslov može imati najviše ${TITLE_MAX} znakova.`;
export const TEXT_MISSING = "Upiši poruku.";
export const TEXT_TOO_LONG = `Poruka može imati najviše ${TEXT_MAX} znakova.`;
export const TOO_MANY_OPEN = `Već imaš ${MAX_OPEN} otvorenih žalbi. Pričekaj da admin odgovori.`;
export const COMPLAINT_NOT_FOUND = "Žalba ne postoji.";
export const COMPLAINT_RESOLVED = "Žalba je riješena. Za novo pitanje otvori novu žalbu.";

// one space between words, no space at the ends (a title); a message keeps its line breaks
export const cleanTitle = (s: string) => s.trim().replace(/\s+/g, " ");
export const cleanText = (s: string) =>
  s
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

// Novi odgovor: the admin wrote after the player last opened it (also on a resolved one, so the closing words are seen)
// · Čeka admina: open, the player wrote last · Odgovoreno: open, the admin wrote last and the player has read it ·
// Riješena: closed by the admin
export type ComplaintState = "new" | "waiting" | "answered" | "resolved";

export type ComplaintFacts = {status: "OPEN" | "RESOLVED"; lastFromAdmin: boolean; lastMessageAt: string; playerReadAt: string};

export function unreadForPlayer(c: ComplaintFacts): boolean {
  return c.lastFromAdmin && Date.parse(c.lastMessageAt) > Date.parse(c.playerReadAt);
}

export function complaintState(c: ComplaintFacts): ComplaintState {
  if (unreadForPlayer(c)) return "new";
  if (c.status === "RESOLVED") return "resolved";
  return c.lastFromAdmin ? "answered" : "waiting";
}

export const STATE_LABEL: Record<ComplaintState, string> = {new: "Novi odgovor", waiting: "Čeka admina", answered: "Odgovoreno", resolved: "Riješena"};

// Moje žalbe: the open ones (a new answer first, then the latest message first), then the resolved ones (latest first)
export function sortForPlayer<T extends ComplaintFacts & {resolvedAt: string | null}>(rows: readonly T[]): {open: T[]; resolved: T[]} {
  const byLast = (a: T, b: T) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt);
  const open = rows
    .filter((r) => r.status === "OPEN")
    .sort((a, b) => Number(unreadForPlayer(b)) - Number(unreadForPlayer(a)) || byLast(a, b));
  const resolved = rows.filter((r) => r.status === "RESOLVED").sort((a, b) => Date.parse(b.resolvedAt ?? b.lastMessageAt) - Date.parse(a.resolvedAt ?? a.lastMessageAt));
  return {open, resolved};
}

// The line under "Žalbe / prijedlozi" on Zajednica, and the number beside it (only while there is a new answer)
export function zajednicaRow(rows: readonly ComplaintFacts[]): {sub: string; badge: number} {
  const fresh = rows.filter(unreadForPlayer).length;
  if (fresh > 0) return {sub: fresh === 1 ? "Novi odgovor na tvoju žalbu" : `${fresh} ${plural(fresh, "novi odgovor", "nova odgovora", "novih odgovora")}`, badge: fresh};
  const waiting = rows.filter((r) => complaintState(r) === "waiting").length;
  if (waiting > 0) return {sub: `${waiting} ${plural(waiting, "žalba čeka", "žalbe čekaju", "žalbi čeka")} odgovor admina`, badge: 0};
  if (rows.some((r) => complaintState(r) === "answered")) return {sub: "Admin je odgovorio", badge: 0};
  if (rows.length > 0) return {sub: "Sve žalbe su riješene", badge: 0};
  return {sub: NO_COMPLAINTS, badge: 0};
}

// before the player's first complaint, and while the list loads
export const NO_COMPLAINTS = "Pošalji žalbu ili prijedlog adminu";

// The admin's tabs: Čekaju (open, the player wrote last; the oldest first), Odgovorene (open, the admin wrote last)
// and Riješene (both latest first)
export type AdminTab = "cekaju" | "odgovorene" | "rijesene";

export function adminTab(c: Pick<ComplaintFacts, "status" | "lastFromAdmin">): AdminTab {
  if (c.status === "RESOLVED") return "rijesene";
  return c.lastFromAdmin ? "odgovorene" : "cekaju";
}

export function adminList<T extends ComplaintFacts>(rows: readonly T[], tab: AdminTab): T[] {
  const t = (r: T) => Date.parse(r.lastMessageAt);
  return rows.filter((r) => adminTab(r) === tab).sort((a, b) => (tab === "cekaju" ? t(a) - t(b) : t(b) - t(a)));
}

export const waitingCount = (rows: readonly Pick<ComplaintFacts, "status" | "lastFromAdmin">[]) => rows.filter((r) => adminTab(r) === "cekaju").length;

// ---------- times, as the league reads them (Zagreb) ----------

const WEEKDAY = ["Nedjelja", "Ponedjeljak", "Utorak", "Srijeda", "Četvrtak", "Petak", "Subota"];
const PARTS = new Intl.DateTimeFormat("en-GB", {timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"});

function zagreb(iso: string) {
  const p = Object.fromEntries(PARTS.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`;
  return {day, dm: `${Number(p.day)}.${Number(p.month)}.`, hm: `${p.hour}:${p.minute}`, weekday: WEEKDAY[new Date(`${day}T12:00:00Z`).getUTCDay()]};
}

const dayBefore = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

// "Danas", "Jučer" or "Utorak, 16.12.": the line between a thread's days
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = zagreb(iso);
  const today = zagreb(now.toISOString()).day;
  if (d.day === today) return "Danas";
  if (d.day === dayBefore(today)) return "Jučer";
  return `${d.weekday}, ${d.dm}`;
}

// "22:14": a message's time
export const timeLabel = (iso: string) => zagreb(iso).hm;

// a list row's time: "danas 12:40", "jučer 9:20" or "15.12."
export function whenLabel(iso: string, now: Date = new Date()): string {
  const d = zagreb(iso);
  const today = zagreb(now.toISOString()).day;
  if (d.day === today) return `danas ${d.hm}`;
  if (d.day === dayBefore(today)) return `jučer ${d.hm}`;
  return d.dm;
}

// the messages split by day, for the thread
export function byDay<T extends {createdAt: string}>(messages: readonly T[], now: Date = new Date()): {day: string; messages: T[]}[] {
  const out: {day: string; messages: T[]}[] = [];
  for (const m of messages) {
    const day = dayLabel(m.createdAt, now);
    const last = out[out.length - 1];
    if (last && last.day === day) last.messages.push(m);
    else out.push({day, messages: [m]});
  }
  return out;
}
