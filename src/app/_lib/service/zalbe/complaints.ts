import {prisma} from "@/app/_lib/prisma";
import {can} from "@/app/_lib/auth/permissions";
import {ForbiddenError} from "@/app/_lib/auth/forbidden";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import {NotFoundError} from "@/app/_lib/service/admin/tables";
import {displayName} from "@/app/_lib/players/names";
import type {Viewer} from "@/app/_lib/players/privacy";
import {PLAYER_PHOTO, photoContext} from "@/app/_lib/service/players/photos";
import {cleanText, cleanTitle, COMPLAINT_NOT_FOUND, COMPLAINT_RESOLVED, MAX_OPEN, TEXT_MAX, TEXT_MISSING, TEXT_TOO_LONG, TITLE_MAX, TITLE_MISSING, TITLE_TOO_LONG, TOO_MANY_OPEN} from "@/app/_lib/zalbe/rules";
import type {AdminComplaintRow, ComplaintRow, ComplaintThread} from "@/app/_interfaces/zalbe";

// Knjiga žalbi (KNJIGA_ZALBI_PLAN.md): a player writes a complaint to the admin and the two write to each other until
// the admin marks it resolved. A player reads only their own; whoever has complaint.manage reads them all. Nothing is
// edited or deleted.

const ROW = {id: true, title: true, status: true, created_at: true, last_message_at: true, last_from_admin: true, player_read_at: true, resolved_at: true} as const;

type RowData = {id: number; title: string; status: "OPEN" | "RESOLVED"; created_at: Date; last_message_at: Date; last_from_admin: boolean; player_read_at: Date; resolved_at: Date | null};

const toRow = (r: RowData): ComplaintRow => ({
  id: r.id,
  title: r.title,
  status: r.status,
  createdAt: r.created_at.toISOString(),
  lastMessageAt: r.last_message_at.toISOString(),
  lastFromAdmin: r.last_from_admin,
  playerReadAt: r.player_read_at.toISOString(),
  resolvedAt: r.resolved_at?.toISOString() ?? null,
});

function checkTitle(raw: string): string {
  const title = cleanTitle(raw);
  if (!title) throw new InvalidResultError(TITLE_MISSING);
  if (title.length > TITLE_MAX) throw new InvalidResultError(TITLE_TOO_LONG);
  return title;
}

function checkText(raw: string): string {
  const text = cleanText(raw);
  if (!text) throw new InvalidResultError(TEXT_MISSING);
  if (text.length > TEXT_MAX) throw new InvalidResultError(TEXT_TOO_LONG);
  return text;
}

const manages = (viewer: Viewer) => can(viewer, "complaint.manage");

// Nova žalba: the complaint and its first message, read by its author already
export async function createComplaint(viewer: Viewer, req: {title: string; text: string}): Promise<{id: number}> {
  const title = checkTitle(req.title);
  const text = checkText(req.text);
  // the player's row is locked while their open complaints are counted: two Nova žalba at once never make a sixth
  const c = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Player" WHERE id = ${viewer.id} FOR UPDATE`;
    const open = await tx.complaint.count({where: {player_id: viewer.id, status: "OPEN"}});
    if (open >= MAX_OPEN) throw new InvalidResultError(TOO_MANY_OPEN);
    const now = new Date();
    return tx.complaint.create({
      data: {
        player_id: viewer.id,
        title,
        created_at: now,
        last_message_at: now,
        last_from_admin: false,
        player_read_at: now,
        messages: {create: {author_id: viewer.id, from_admin: false, text, created_at: now}},
      },
      select: {id: true},
    });
  });
  return {id: c.id};
}

// Moje žalbe: every complaint of the viewer's, newest message first (the screen groups and sorts them, rules.ts)
export async function myComplaints(viewer: Viewer): Promise<ComplaintRow[]> {
  const rows = await prisma.complaint.findMany({where: {player_id: viewer.id}, orderBy: {last_message_at: "desc"}, take: 200, select: ROW});
  return rows.map(toRow);
}

// The admin's Žalbe: every player's, with how many of the player's messages wait since the admin last wrote
export async function allComplaints(viewer: Viewer): Promise<AdminComplaintRow[]> {
  if (!manages(viewer)) throw new ForbiddenError();
  const [rows, photos] = await Promise.all([
    prisma.complaint.findMany({
      orderBy: {last_message_at: "desc"},
      take: 500,
      select: {
        ...ROW,
        player: {select: {id: true, first_name: true, last_name: true, username: true, ...PLAYER_PHOTO}},
        messages: {orderBy: {created_at: "desc"}, take: 20, select: {from_admin: true}},
      },
    }),
    photoContext(viewer),
  ]);
  return rows.map(({player, messages, ...r}) => {
    const lastAdmin = messages.findIndex((m) => m.from_admin);
    return {
      ...toRow(r),
      player: {id: player.id, name: displayName(player), photoUrl: photos.player({id: player.id, photo_updated_at: player.photo_updated_at, photo_visibility: player.photo_visibility})},
      waiting: r.status === "OPEN" && !r.last_from_admin ? (lastAdmin < 0 ? messages.length : lastAdmin) : 0,
    };
  });
}

async function findComplaint(viewer: Viewer, id: number) {
  const c = await prisma.complaint.findUnique({where: {id}, select: {id: true, player_id: true, status: true}});
  // someone else's complaint is as good as missing for a player: they never learn it exists
  if (!c || (c.player_id !== viewer.id && !manages(viewer))) throw new NotFoundError(COMPLAINT_NOT_FOUND);
  return {...c, mine: c.player_id === viewer.id};
}

// One complaint with its messages. Its author opening it reads the admin's answers (Novi odgovor goes away).
export async function complaintThread(viewer: Viewer, id: number): Promise<ComplaintThread> {
  const found = await findComplaint(viewer, id);
  if (found.mine) await prisma.complaint.update({where: {id}, data: {player_read_at: new Date()}});
  const [c, photos] = await Promise.all([
    prisma.complaint.findUniqueOrThrow({
      where: {id},
      select: {
        ...ROW,
        player: {select: {id: true, first_name: true, last_name: true, username: true, ...PLAYER_PHOTO, teamPlayers: {select: {team: {select: {team_name: true}}}}}},
        messages: {orderBy: [{created_at: "asc"}, {id: "asc"}], select: {id: true, from_admin: true, text: true, created_at: true}},
      },
    }),
    photoContext(viewer),
  ]);
  const {player, messages, ...r} = c;
  return {
    ...toRow(r),
    mine: found.mine,
    player: {
      id: player.id,
      name: displayName(player),
      photoUrl: photos.player({id: player.id, photo_updated_at: player.photo_updated_at, photo_visibility: player.photo_visibility}),
      teams: player.teamPlayers.map((tp) => tp.team.team_name),
    },
    messages: messages.map((m) => ({id: m.id, fromAdmin: m.from_admin, text: m.text, createdAt: m.created_at.toISOString()})),
  };
}

// A message in an open complaint: its author writes as the player, whoever manages complaints as the admin
export async function sendMessage(viewer: Viewer, id: number, raw: string): Promise<void> {
  const text = checkText(raw);
  const found = await findComplaint(viewer, id);
  const fromAdmin = !found.mine;
  await prisma.$transaction(async (tx) => {
    // the status is read again under the row lock, and the time taken after it: a message never lands on a complaint
    // resolved a moment ago, nor after its resolved_at (resolveComplaint takes the same lock)
    const [row] = await tx.$queryRaw<{status: string}[]>`SELECT status::text FROM "Complaint" WHERE id = ${id} FOR UPDATE`;
    if (!row) throw new NotFoundError(COMPLAINT_NOT_FOUND);
    if (row.status !== "OPEN") throw new InvalidResultError(COMPLAINT_RESOLVED);
    const now = new Date();
    await tx.complaintMessage.create({data: {complaint_id: id, author_id: viewer.id, from_admin: fromAdmin, text, created_at: now}});
    await tx.complaint.update({
      where: {id},
      data: {last_message_at: now, last_from_admin: fromAdmin, ...(fromAdmin ? {} : {player_read_at: now})},
    });
  });
}

// Označi kao riješenu (the admin's). Resolving again changes nothing.
export async function resolveComplaint(viewer: Viewer, id: number): Promise<void> {
  if (!manages(viewer)) throw new ForbiddenError();
  await prisma.$transaction(async (tx) => {
    // the lock sendMessage takes: a message being written lands before resolved_at, or is refused
    const [row] = await tx.$queryRaw<{status: string}[]>`SELECT status::text FROM "Complaint" WHERE id = ${id} FOR UPDATE`;
    if (!row) throw new NotFoundError(COMPLAINT_NOT_FOUND);
    if (row.status === "RESOLVED") return;
    await tx.complaint.update({where: {id}, data: {status: "RESOLVED", resolved_at: new Date(), resolved_by: viewer.id}});
  });
}
