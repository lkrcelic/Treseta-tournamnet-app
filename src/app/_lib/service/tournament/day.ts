import {Prisma} from "@prisma/client";
import {prisma} from "@/app/_lib/prisma";
import {Viewer} from "@/app/_lib/players/privacy";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import {NotFoundError} from "@/app/_lib/service/admin/tables";
import {admittedFromWaiting, arrivalPhase, arrivalWindow, DayEntry, hasRoom, startSwitch} from "@/app/_lib/tournamentDay";
import {lockTournament} from "./lock";
import {TOURNAMENT_NOT_FOUND} from "./tournaments";

// A tournament's day (Potvrda dolaska): Tu smo from Okupljanje to Početak, the switch at the start time, joining from
// the next Kolo (Tu smo · Želimo uskočiti) and leaving (Odlazimo), and the admin's one button beside a team's Dolazak
// (Potvrdi dolazak → Otišli → Vrati ekipu, DECISIONS 148), Ubaci (Aktivna) and Isključi ekipu. Every change holds the
// tournament's lock.

type Tx = Prisma.TransactionClient;

export const DAY_NOT_STARTED = "Potvrda dolaska još nije otvorena.";
export const LAST_KOLO_MADE = "Zadnje kolo je već složeno: više se ne može uskočiti.";

// The tournament's last Kolo exists (a draft counts): there is no next Kolo to come into
export async function lastKoloIsMade(tx: Tx, t: {tournament_id: number; rounds: number}): Promise<boolean> {
  return (await tx.round.count({where: {tournamentRounds: {some: {tournament_id: t.tournament_id}}, round_number: {gte: t.rounds}}})) > 0;
}

// Švicarac + playoff (DECISIONS 168): a team that leaves, comes back or is excluded changes Glavna and Repasaž, so a
// waiting draft that seats other teams is made again (kola.ts; imported when needed, as kola.ts reads this file)
async function afterTeamChange(tournamentId: number): Promise<void> {
  const {remakeStaleStagedDraft} = await import("./kola");
  await remakeStaleStagedDraft(tournamentId);
}

export const STAGED_NO_LEAVING = "U playoffu nema odlaska: ako ne možete igrati, javite se organizatoru.";
export const STAGED_NO_JOINING = "Švicarac + playoff: nakon početka u turnir ulaze samo ekipe koje su igrale Kolo 1.";
export const STAGED_PLAYOFF_STARTED = "Playoff je počeo: u turnir se više ne ulazi.";

// Švicarac + playoff once started (DECISIONS 168): the Kolos published so far, and whether the team has sat at one
async function stagedProgress(tx: Tx, t: {tournament_id: number}, teamId: number): Promise<{last: number; played: boolean}> {
  const r = await tx.round.aggregate({_max: {round_number: true}, where: {tournamentRounds: {some: {tournament_id: t.tournament_id}}, status: "PUBLISHED"}});
  const played = await tx.round.count({where: {tournamentRounds: {some: {tournament_id: t.tournament_id}}, status: "PUBLISHED", OR: [{team1_id: teamId}, {team2_id: teamId}]}});
  return {last: r._max.round_number ?? 0, played: played > 0};
}

// Tu smo · Želimo uskočiti in a started Švicarac + playoff: only a team of Kolo 1 that left comes back (Glavna is drawn
// from Kolo 1's teams), and only while the Swiss is played
async function refuseStagedJoin(tx: Tx, t: {tournament_id: number; format: string; rounds: number; started_at: Date | null}, teamId: number) {
  if (t.format !== "SWISS_PLAYOFF" || !t.started_at) return;
  const {last, played} = await stagedProgress(tx, t, teamId);
  if (last > t.rounds) throw new InvalidResultError(STAGED_PLAYOFF_STARTED);
  if (!played) throw new InvalidResultError(STAGED_NO_JOINING);
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export function windowOf(t: {date: Date; gathering_time: string | null; start_time: string | null}) {
  return arrivalWindow({date: isoDay(t.date), gathering_time: t.gathering_time, start_time: t.start_time});
}

// The day's switch has run, or the tournament started some other way (Kolo 1 published, or no start time)
export const dayClosed = (t: {arrival_closed_at: Date | null; started_at: Date | null}) => t.arrival_closed_at != null || t.started_at != null;

export async function dayEntries(tx: Tx, tournamentId: number): Promise<DayEntry[]> {
  const rows = await tx.tournamentTeam.findMany({
    where: {tournament_id: tournamentId},
    select: {team_id: true, status: true, registered_at: true, arrived_at: true, active: true, excluded_at: true},
  });
  return rows.map((r) => ({
    teamId: r.team_id,
    status: r.status,
    registeredAt: r.registered_at,
    arrived: r.arrived_at != null,
    active: r.active,
    excluded: r.excluded_at != null,
  }));
}

const entryKey = (tournamentId: number, teamId: number) => ({tournament_id_team_id: {tournament_id: tournamentId, team_id: teamId}});

// After the start: the confirmed teams of the waiting list come in while there is room (from the next Kolo)
export async function fillPlaces(tx: Tx, tournamentId: number, maxTeams: number | null): Promise<void> {
  for (const teamId of admittedFromWaiting(await dayEntries(tx, tournamentId), maxTeams)) {
    await tx.tournamentTeam.update({where: entryKey(tournamentId, teamId), data: {status: "REGISTERED", active: true}});
  }
}

// The start time's switch (run by the clock once Početak has come): sign-ups close (a tournament with Otvorene
// prijave keeps them open), the teams in that didn't confirm become inactive (still signed up), and the confirmed
// waiting teams come in while there is room. Once.
export async function closeArrival(tx: Tx, tournamentId: number, now: Date): Promise<boolean> {
  const t = await tx.tournament.findUnique({where: {tournament_id: tournamentId}});
  if (!t || t.cancelled_at || dayClosed(t)) return false;
  const window = windowOf(t);
  if (!window || now.getTime() < window.closes.getTime()) return false;
  await runStartSwitch(tx, t, now);
  return true;
}

// The switch itself, at the start time or when Kolo 1 goes out before it (publishKolo): what the start time does
// happens then, so the teams that play Kolo 1 are the ones its draft was made from (koloTeams)
export async function runStartSwitch(tx: Tx, t: {tournament_id: number; max_teams: number | null; open_signups: boolean}, now: Date): Promise<void> {
  const tournamentId = t.tournament_id;
  const {inactive, admitted} = startSwitch(await dayEntries(tx, tournamentId), t.max_teams);
  if (inactive.length > 0) await tx.tournamentTeam.updateMany({where: {tournament_id: tournamentId, team_id: {in: inactive}}, data: {active: false}});
  for (const teamId of admitted) await tx.tournamentTeam.update({where: entryKey(tournamentId, teamId), data: {status: "REGISTERED", active: true}});
  // Otvorene prijave: the switch still decides who is here, but sign-ups stay open for the rest of the tournament
  await tx.tournament.update({where: {tournament_id: tournamentId}, data: {arrival_closed_at: now, ...(t.open_signups ? {} : {registrations_open: false})}});
}

// Podaci moved Početak back into the future before Kolo 1 (DECISIONS 162: a tournament saved with a date already past,
// then put right): the switch is undone. Sign-ups open, the teams it left inactive play again, and on another date
// nobody has come yet, so Tu smo starts over and the teams that left (Odlazimo, Otišli) are back too; on the same date
// the teams that came stay confirmed and those that left stay out. An excluded team stays out. The caller puts the
// waiting list right for the limit (applyLimit), since the switch may have let confirmed waiting teams in.
export async function reopenArrival(tx: Tx, tournamentId: number, otherDate: boolean): Promise<void> {
  const mine = {tournament_id: tournamentId, excluded_at: null};
  if (otherDate) {
    await tx.tournamentTeam.updateMany({where: mine, data: {active: true, arrived_at: null, arrived_by: null, arrived_by_admin: false, left_at: null}});
  } else {
    await tx.tournamentTeam.updateMany({where: {...mine, active: false, left_at: null}, data: {active: true}});
  }
  await tx.tournament.update({where: {tournament_id: tournamentId}, data: {arrival_closed_at: null, registrations_open: true}});
}

async function lockedTournament(tx: Tx, tournamentId: number) {
  await lockTournament(tx, tournamentId);
  const t = await tx.tournament.findUnique({where: {tournament_id: tournamentId}});
  if (!t) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
  if (t.cancelled_at) throw new InvalidResultError("Turnir je otkazan.");
  return t;
}

// The viewer's entry in the tournament (in it or waiting)
async function myEntry(tx: Tx, tournamentId: number, viewer: Viewer) {
  const entry = await tx.tournamentTeam.findFirst({
    where: {tournament_id: tournamentId, team: {teamPlayers: {some: {player_id: viewer.id}}}},
  });
  if (!entry) throw new InvalidResultError("Tvoja ekipa nije prijavljena na ovaj turnir.");
  return entry;
}

export type ArrivalAction = "confirm" | "cancel" | "join" | "leave";

// A team's own buttons on the tournament day: Tu smo (confirm, from Okupljanje to Početak; after the start it is
// join), Ipak otkazujemo (cancel, until Početak), Tu smo · Želimo uskočiti (join: an inactive team plays from the next
// Kolo, or waits when the tournament is full), Odlazimo (leave: inactive from the next Kolo, a confirmed waiting team
// takes its place). Any of its players presses them for the whole team.
export async function arrivalAction(tournamentId: number, viewer: Viewer, action: ArrivalAction): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const t = await lockedTournament(tx, tournamentId);
    const now = new Date();
    await closeArrival(tx, tournamentId, now);
    const fresh = (await tx.tournament.findUnique({where: {tournament_id: tournamentId}}))!;
    const entry = await myEntry(tx, tournamentId, viewer);
    if (entry.excluded_at) throw new InvalidResultError("Ekipa je isključena iz turnira. Za povratak se javi organizatoru.");
    const phase = arrivalPhase(windowOf(t), now, fresh.arrival_closed_at);
    const closed = dayClosed(fresh);

    if (action === "confirm" && !closed) {
      if (phase !== "open") throw new InvalidResultError(DAY_NOT_STARTED);
      if (entry.arrived_at) return;
      await tx.tournamentTeam.update({where: entryKey(tournamentId, entry.team_id), data: {arrived_at: now, arrived_by: viewer.id, arrived_by_admin: false, left_at: null}});
      return;
    }
    if (action === "cancel") {
      if (closed) throw new InvalidResultError("Turnir je počeo: potvrda se više ne otkazuje. Ako odlazite, stisni Odlazimo.");
      await tx.tournamentTeam.update({where: entryKey(tournamentId, entry.team_id), data: {arrived_at: null, arrived_by: null, arrived_by_admin: false}});
      return;
    }
    if (action === "confirm" || action === "join") {
      if (!closed) throw new InvalidResultError(DAY_NOT_STARTED);
      await joinFromNextKolo(tx, fresh, entry.team_id, {arrived_by: viewer.id, arrived_by_admin: false}, now);
      return;
    }
    // leave: the admin sees Otišla with the time (left_at)
    if (!closed) throw new InvalidResultError("Prije početka turnira ekipu odjavljuješ s turnira.");
    // Švicarac + playoff: no Odlazimo in the playoff (the user, 15.12., DECISIONS 168)
    if (fresh.format === "SWISS_PLAYOFF" && fresh.started_at && (await stagedProgress(tx, fresh, entry.team_id)).last > fresh.rounds) {
      throw new InvalidResultError(STAGED_NO_LEAVING);
    }
    if (entry.status === "WAITING") {
      await tx.tournamentTeam.update({where: entryKey(tournamentId, entry.team_id), data: {arrived_at: null, arrived_by: null, arrived_by_admin: false, left_at: now}});
      return;
    }
    if (!entry.active) return;
    await tx.tournamentTeam.update({where: entryKey(tournamentId, entry.team_id), data: {active: false, left_at: now}});
    await fillPlaces(tx, tournamentId, fresh.max_teams);
  });
  await afterTeamChange(tournamentId);
}

// After the start, a team that has come: an inactive team in plays from the next Kolo when there is room, else it waits
// (on the waiting list, confirmed); a waiting team is confirmed and comes in when there is room. Once the last Kolo is
// made (a draft too) there is no next Kolo: a team that doesn't play can't join.
async function joinFromNextKolo(tx: Tx, t: {tournament_id: number; max_teams: number | null; rounds: number; format: string; started_at: Date | null}, teamId: number, by: {arrived_by: number | null; arrived_by_admin: boolean}, now: Date) {
  const entry = await tx.tournamentTeam.findUniqueOrThrow({where: entryKey(t.tournament_id, teamId)});
  if (!(entry.status === "REGISTERED" && entry.active)) await refuseStagedJoin(tx, t, teamId);
  if (!(entry.status === "REGISTERED" && entry.active) && (await lastKoloIsMade(tx, t))) throw new InvalidResultError(LAST_KOLO_MADE);
  // back after leaving: no longer Otišla
  const arrival = entry.arrived_at ? {left_at: null} : {arrived_at: now, ...by, left_at: null};
  if (entry.status === "REGISTERED") {
    if (entry.active) {
      if (!entry.arrived_at || entry.left_at) await tx.tournamentTeam.update({where: entryKey(t.tournament_id, teamId), data: arrival});
      return;
    }
    const room = hasRoom(await dayEntries(tx, t.tournament_id), t.max_teams);
    await tx.tournamentTeam.update({
      where: entryKey(t.tournament_id, teamId),
      // full: it waits, first in line by its sign-up time
      data: room ? {...arrival, active: true} : {...arrival, status: "WAITING", active: true},
    });
    return;
  }
  await tx.tournamentTeam.update({where: entryKey(t.tournament_id, teamId), data: arrival});
  await fillPlaces(tx, t.tournament_id, t.max_teams);
}

// ---------- the admin ----------

async function adminEntry(tx: Tx, tournamentId: number, teamId: number) {
  const entry = await tx.tournamentTeam.findUnique({where: entryKey(tournamentId, teamId)});
  if (!entry) throw new NotFoundError("Ekipa nije prijavljena na ovaj turnir.");
  return entry;
}

// The admin's one button beside a team's Dolazak (DECISIONS 146, 148). Potvrdi dolazak (arrived; Vrati ekipu after
// Otišli is the same): before the start time the team is here, after it the team comes in from the next Kolo as by its
// own Tu smo · Želimo uskočiti. Otišli (not arrived): before Kolo 1 the team is no longer here and shows Otišla with
// the time, so the start time's switch leaves it out, or, once the switch has run, it stops playing and a confirmed
// waiting team takes its place; once Kolo 1 is out it is excluded as Otišla (LEFT), its Kolos played staying in the
// standings, and Vrati ekipu is restoreTeam. A waiting team that leaves is only no longer here.
export async function adminSetArrival(tournamentId: number, teamId: number, arrived: boolean): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const t = await lockedTournament(tx, tournamentId);
    const now = new Date();
    await closeArrival(tx, tournamentId, now);
    const entry = await adminEntry(tx, tournamentId, teamId);
    const fresh = (await tx.tournament.findUnique({where: {tournament_id: tournamentId}}))!;
    if (!arrived) {
      if (entry.excluded_at) return;
      if (fresh.started_at && entry.status === "REGISTERED") {
        await exclude(tx, fresh, teamId, "LEFT");
        return;
      }
      const stops = dayClosed(fresh) && entry.status === "REGISTERED" && entry.active;
      await tx.tournamentTeam.update({
        where: entryKey(tournamentId, teamId),
        data: {arrived_at: null, arrived_by: null, arrived_by_admin: false, left_at: now, ...(stops ? {active: false} : {})},
      });
      if (stops) await fillPlaces(tx, tournamentId, fresh.max_teams);
      return;
    }
    if (entry.excluded_at) throw new InvalidResultError("Ekipa je isključena: prvo je vrati u turnir.");
    if (!dayClosed(fresh)) {
      await tx.tournamentTeam.update({
        where: entryKey(tournamentId, teamId),
        data: entry.arrived_at ? {left_at: null} : {arrived_at: now, arrived_by: null, arrived_by_admin: true, left_at: null},
      });
      return;
    }
    await joinFromNextKolo(tx, t, teamId, {arrived_by: null, arrived_by_admin: true}, now);
  });
  await afterTeamChange(tournamentId);
}

// Once the day is closed (the start time's switch ran, or Kolo 1 is out), the admin putting a team into play says it is
// here: its arrival is marked as the admin's Označi dolazak if it has none, since only a confirmed team is paired
// (koloTeams). Before that the team still confirms by itself.
export const adminArrival = (t: {arrival_closed_at: Date | null; started_at: Date | null}, entry: {arrived_at: Date | null}, now: Date) =>
  dayClosed(t) && !entry.arrived_at ? {arrived_at: now, arrived_by: null, arrived_by_admin: true} : {};

// The Aktivna switch (the request stays; no screen has it since 11.12.2026, DECISIONS 148): a team in plays the next
// Kolo or not. Switching on a waiting team lets it in (Ubaci u turnir:
// the limit grows by one when it is full). After the start switching a team on also marks its arrival (adminArrival).
export async function adminSetActive(tournamentId: number, teamId: number, active: boolean): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const t = await lockedTournament(tx, tournamentId);
    const entry = await adminEntry(tx, tournamentId, teamId);
    if (entry.excluded_at) throw new InvalidResultError("Ekipa je isključena: prvo je vrati u turnir.");
    const arrival = active ? adminArrival(t, entry, new Date()) : {};
    if (entry.status === "WAITING") {
      if (!active) return;
      await refuseStagedJoin(tx, t, teamId);
      const full = !hasRoom(await dayEntries(tx, tournamentId), t.max_teams);
      await tx.tournamentTeam.update({where: entryKey(tournamentId, teamId), data: {status: "REGISTERED", active: true, ...arrival}});
      if (full && t.max_teams != null) await tx.tournament.update({where: {tournament_id: tournamentId}, data: {max_teams: t.max_teams + 1}});
      return;
    }
    if (entry.active === active) return;
    if (active) await refuseStagedJoin(tx, t, teamId);
    await tx.tournamentTeam.update({where: entryKey(tournamentId, teamId), data: {active, ...arrival}});
    if (!active && dayClosed(t)) await fillPlaces(tx, tournamentId, t.max_teams);
  });
  await afterTeamChange(tournamentId);
}

// The last Kolo out (the one a team is excluded after)
async function lastKolo(tx: Tx, tournamentId: number): Promise<number> {
  const r = await tx.round.aggregate({_max: {round_number: true}, where: {tournamentRounds: {some: {tournament_id: tournamentId}}, status: "PUBLISHED"}});
  return r._max.round_number ?? 0;
}

// Out of the rest of the tournament after the last Kolo out, its Kolos played staying in the standings; a confirmed
// waiting team takes its place
async function exclude(tx: Tx, t: {tournament_id: number; max_teams: number | null}, teamId: number, reason: "ADMIN" | "LEFT") {
  await tx.tournamentTeam.update({
    where: entryKey(t.tournament_id, teamId),
    data: {excluded_at: new Date(), excluded_kolo: await lastKolo(tx, t.tournament_id), excluded_reason: reason},
  });
  await fillPlaces(tx, t.tournament_id, t.max_teams);
}

// Isključi ekipu (once the tournament has started; before it the team is removed instead). The screens have Otišli
// in its place since 11.12.2026 (DECISIONS 148); the request stays.
export async function excludeTeam(tournamentId: number, teamId: number): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const t = await lockedTournament(tx, tournamentId);
    if (!t.started_at) throw new InvalidResultError("Turnir još nije počeo: ekipu makni s turnira.");
    const entry = await adminEntry(tx, tournamentId, teamId);
    if (entry.excluded_at) return;
    await exclude(tx, t, teamId, "ADMIN");
  });
  await afterTeamChange(tournamentId);
}

// Vrati: an excluded team is back from the next Kolo (active), whatever excluded it
export async function restoreTeam(tournamentId: number, teamId: number): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const t = await lockedTournament(tx, tournamentId);
    const entry = await adminEntry(tx, tournamentId, teamId);
    if (!entry.excluded_at) return;
    // Švicarac + playoff: as Tu smo, only a team of Kolo 1 and not in the playoff (DECISIONS 168)
    await refuseStagedJoin(tx, t, teamId);
    await tx.tournamentTeam.update({
      where: entryKey(tournamentId, teamId),
      data: {excluded_at: null, excluded_kolo: null, excluded_reason: null, active: true, status: "REGISTERED", left_at: null},
    });
  });
  await afterTeamChange(tournamentId);
}
