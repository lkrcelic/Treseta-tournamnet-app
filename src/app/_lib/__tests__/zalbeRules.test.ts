import assert from "node:assert/strict";
import {test} from "node:test";
import {adminList, byDay, cleanText, cleanTitle, complaintState, dayLabel, sortForPlayer, waitingCount, whenLabel, zajednicaRow} from "@/app/_lib/zalbe/rules";

// Knjiga žalbi (KNJIGA_ZALBI_PLAN.md, DECISIONS 167): a complaint's state, the order of the player's and the admin's
// lists, Zajednica's row and its count, and the days and times a thread shows.

type R = {id: number; status: "OPEN" | "RESOLVED"; lastFromAdmin: boolean; lastMessageAt: string; playerReadAt: string; resolvedAt: string | null};
const at = (h: number) => new Date(Date.UTC(2026, 11, 17, h)).toISOString();
const row = (id: number, o: Partial<R>): R => ({id, status: "OPEN", lastFromAdmin: false, lastMessageAt: at(10), playerReadAt: at(10), resolvedAt: null, ...o});

test("an admin's answer the player hasn't opened is Novi odgovor, also on a complaint the admin then resolved", () => {
  assert.equal(complaintState(row(1, {lastFromAdmin: true, lastMessageAt: at(12), playerReadAt: at(10)})), "new");
  assert.equal(complaintState(row(1, {status: "RESOLVED", lastFromAdmin: true, lastMessageAt: at(12), playerReadAt: at(10), resolvedAt: at(12)})), "new");
});

test("the player wrote last: Čeka admina; the admin wrote last and it was read: Odgovoreno; closed and read: Riješena", () => {
  assert.equal(complaintState(row(1, {})), "waiting");
  assert.equal(complaintState(row(1, {lastFromAdmin: true, lastMessageAt: at(12), playerReadAt: at(13)})), "answered");
  assert.equal(complaintState(row(1, {status: "RESOLVED", resolvedAt: at(12), playerReadAt: at(13)})), "resolved");
  // a player's own message never counts as new for them
  assert.equal(complaintState(row(1, {lastMessageAt: at(12), playerReadAt: at(10)})), "waiting");
});

test("Moje žalbe: open ones on top with a new answer first, then by the latest message; resolved ones latest first", () => {
  const rows = [
    row(1, {lastMessageAt: at(14)}),
    row(2, {lastFromAdmin: true, lastMessageAt: at(11), playerReadAt: at(10)}),
    row(3, {status: "RESOLVED", resolvedAt: at(9)}),
    row(4, {lastMessageAt: at(15)}),
    row(5, {status: "RESOLVED", resolvedAt: at(13)}),
  ];
  const {open, resolved} = sortForPlayer(rows);
  assert.deepEqual(open.map((r) => r.id), [2, 4, 1]);
  assert.deepEqual(resolved.map((r) => r.id), [5, 3]);
});

test("Zajednica's row counts only new answers; otherwise it says what waits, what is answered, or that all are resolved", () => {
  assert.deepEqual(zajednicaRow([]), {sub: "Pošalji žalbu ili prijedlog adminu", badge: 0});
  const fresh = row(1, {lastFromAdmin: true, lastMessageAt: at(12), playerReadAt: at(10)});
  assert.deepEqual(zajednicaRow([fresh, row(2, {})]), {sub: "Novi odgovor na tvoju žalbu", badge: 1});
  assert.deepEqual(zajednicaRow([fresh, {...fresh, id: 3}]), {sub: "2 nova odgovora", badge: 2});
  assert.equal(zajednicaRow([fresh, {...fresh, id: 3}, {...fresh, id: 4}, {...fresh, id: 5}, {...fresh, id: 6}]).sub, "5 novih odgovora");
  // the admin answered and the player read it: no count, but the row says so (it waits on nobody but the player)
  const read = row(7, {lastFromAdmin: true, lastMessageAt: at(12), playerReadAt: at(13)});
  assert.deepEqual(zajednicaRow([read, row(8, {status: "RESOLVED", resolvedAt: at(11)})]), {sub: "Admin je odgovorio", badge: 0});
  // what waits for the admin is said before what is answered
  assert.equal(zajednicaRow([read, row(9, {})]).sub, "1 žalba čeka odgovor admina");
  assert.deepEqual(zajednicaRow([row(2, {})]), {sub: "1 žalba čeka odgovor admina", badge: 0});
  assert.equal(zajednicaRow([row(2, {}), row(3, {})]).sub, "2 žalbe čekaju odgovor admina");
  assert.equal(zajednicaRow([row(2, {}), row(3, {}), row(4, {}), row(5, {}), row(6, {})]).sub, "5 žalbi čeka odgovor admina");
  assert.deepEqual(zajednicaRow([row(2, {status: "RESOLVED", resolvedAt: at(11)})]), {sub: "Sve žalbe su riješene", badge: 0});
});

test("the admin's Čekaju are the open ones the player wrote last, oldest first; Odgovorene and Riješene latest first", () => {
  const rows = [
    row(1, {lastMessageAt: at(14)}),
    row(2, {lastMessageAt: at(9)}),
    row(3, {lastFromAdmin: true, lastMessageAt: at(8)}),
    row(4, {lastFromAdmin: true, lastMessageAt: at(15)}),
    row(5, {status: "RESOLVED", resolvedAt: at(16), lastMessageAt: at(16)}),
  ];
  assert.deepEqual(adminList(rows, "cekaju").map((r) => r.id), [2, 1]);
  assert.deepEqual(adminList(rows, "odgovorene").map((r) => r.id), [4, 3]);
  assert.deepEqual(adminList(rows, "rijesene").map((r) => r.id), [5]);
  assert.equal(waitingCount(rows), 2);
});

test("a title is one line with single spaces; a message keeps its line breaks but not runs of empty lines", () => {
  assert.equal(cleanTitle("  Krivi   rezultat\n stol 4 "), "Krivi rezultat stol 4");
  assert.equal(cleanText("  Prvi red  \r\n\r\n\r\n\r\nDrugi   red  "), "Prvi red\n\nDrugi red");
});

test("times read in Zagreb: today, yesterday, then the weekday and date; a thread splits by those days", () => {
  const now = new Date("2026-12-17T12:00:00Z");
  // 23:30 UTC on the 16th is 00:30 on the 17th in Zagreb
  assert.equal(dayLabel("2026-12-16T23:30:00Z", now), "Danas");
  assert.equal(dayLabel("2026-12-16T10:00:00Z", now), "Jučer");
  assert.equal(dayLabel("2026-12-15T10:00:00Z", now), "Utorak, 15.12.");
  assert.equal(whenLabel("2026-12-17T11:40:00Z", now), "danas 12:40");
  assert.equal(whenLabel("2026-12-12T11:40:00Z", now), "12.12.");
  const days = byDay([{createdAt: "2026-12-16T10:00:00Z"}, {createdAt: "2026-12-16T21:00:00Z"}, {createdAt: "2026-12-17T08:00:00Z"}], now);
  assert.deepEqual(
    days.map((d) => [d.day, d.messages.length]),
    [
      ["Jučer", 2],
      ["Danas", 1],
    ]
  );
});
