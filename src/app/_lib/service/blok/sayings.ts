import {prisma} from "@/app/_lib/prisma";
import {sayingIndex} from "@/app/_lib/blok/view";
import {SAYING_MAX, SAYING_TOO_LONG} from "@/app/_lib/blok/saying";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import {NotFoundError} from "@/app/_lib/service/admin/tables";
import {displayName} from "@/app/_lib/players/names";
import type {Viewer} from "@/app/_lib/players/privacy";
import type {SayingAdminRow, SayingView} from "@/app/_interfaces/blok";

// Izreka dana (REDESIGN_PLAN.md decision 2 and answers 18, 40, 41): a logged-in player sends a saying, an admin
// approves it on the computer, and the approved sayings take turns one a day in the order they were approved.

// how many of a player's sayings may wait for the admin at once
export const MAX_PENDING = 5;
export const TOO_MANY_PENDING = `Već imaš ${MAX_PENDING} izreka koje čekaju odobrenje. Pričekaj da ih admin pogleda.`;
export const SAYING_NOT_FOUND = "Izreka ne postoji.";

export async function sendSaying(viewer: Viewer, req: {text: string; suit: SayingView["suit"]; showUsername: boolean}): Promise<void> {
  const text = req.text.trim().replace(/\s+/g, " ");
  if (!text || text.length > SAYING_MAX) throw new InvalidResultError(SAYING_TOO_LONG);
  const pending = await prisma.saying.count({where: {author_id: viewer.id, status: "PENDING"}});
  if (pending >= MAX_PENDING) throw new InvalidResultError(TOO_MANY_PENDING);
  await prisma.saying.create({data: {text, suit: req.suit, author_id: viewer.id, show_username: req.showUsername}});
}

// The saying of the day (everyone sees it, answer 41), or null while none is approved. The author's username only
// when they left "Prikaži moj username" on.
export async function sayingOfTheDay(now: Date = new Date()): Promise<SayingView | null> {
  const count = await prisma.saying.count({where: {status: "APPROVED"}});
  const index = sayingIndex(count, now);
  if (index == null) return null;
  const s = await prisma.saying.findFirst({
    where: {status: "APPROVED"},
    orderBy: [{decided_at: "asc"}, {id: "asc"}],
    skip: index,
    select: {text: true, suit: true, show_username: true, author: {select: {username: true, deleted_at: true}}},
  });
  if (!s) return null;
  const username = s.show_username && s.author && !s.author.deleted_at ? s.author.username : null;
  return {text: s.text, suit: s.suit, username};
}

// The admin's Izreke: those waiting first (oldest first), then the decided ones (latest first)
export async function adminSayings(): Promise<SayingAdminRow[]> {
  const rows = await prisma.saying.findMany({
    orderBy: [{decided_at: {sort: "desc", nulls: "first"}}, {created_at: "asc"}],
    take: 300,
    select: {id: true, text: true, suit: true, show_username: true, status: true, created_at: true, decided_at: true, author: {select: {first_name: true, last_name: true, username: true}}},
  });
  return rows.map((r) => ({
    id: r.id,
    text: r.text,
    suit: r.suit,
    author: r.author ? displayName(r.author) : null,
    username: r.author?.username ?? null,
    showUsername: r.show_username,
    status: r.status,
    createdAt: r.created_at.toISOString(),
    decidedAt: r.decided_at?.toISOString() ?? null,
  }));
}

// Odobri / Odbij. Deciding again moves it: an approved saying approved later takes its turn later.
export async function decideSaying(admin: Viewer, id: number, status: "APPROVED" | "REJECTED"): Promise<void> {
  const found = await prisma.saying.findUnique({where: {id}, select: {id: true}});
  if (!found) throw new NotFoundError(SAYING_NOT_FOUND);
  await prisma.saying.update({where: {id}, data: {status, decided_at: new Date(), decided_by: admin.id}});
}
