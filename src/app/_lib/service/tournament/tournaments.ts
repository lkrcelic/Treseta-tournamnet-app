import {Prisma} from "@prisma/client";
import {prisma} from "@/app/_lib/prisma";
import {locationRefused} from "@/app/_lib/service/location/locations";
import {Viewer} from "@/app/_lib/players/privacy";
import {displayName} from "@/app/_lib/players/names";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import {NotFoundError} from "@/app/_lib/service/admin/tables";
import {ForbiddenError} from "@/app/_lib/auth/forbidden";
import {canManageTournament, NOT_YOUR_TOURNAMENT, ownTournamentFilter} from "@/app/_lib/auth/ownership";
import {playerPhotoUrls, teamPhotoUrls} from "@/app/_lib/service/players/photos";
import {AdminTournament, MyLastTable, MyResult, MyTeamOption, RemovedEntryView, TournamentCard, TournamentDetail, TournamentRequest, TournamentResults} from "@/app/_interfaces/tournament";
import {activeBans, teamPlayBans} from "@/app/_lib/service/bans/bans";
import {banDay} from "@/app/_lib/bans";
import {teamLabel} from "@/app/_lib/bye";
import {lastKoloMade, publishedKolaError, signUpsCloseWithSwitch, signUpsOpenNow} from "@/app/_lib/tournaments";
import {playersInOtherEntries, rebalance} from "@/app/_lib/tournamentEntries";
import {normalizePhone} from "@/app/_lib/phone";
import {formatOfRequest, ORGANIZER_PHONE_REQUIRED} from "@/app/_interfaces/tournament";
import {FORMAT_LOCKED, formatErrors, FormatSettings, formatSettingsOf, lockedFormatChanged, SWISS_SETTINGS} from "@/app/_lib/tournamentFormat";
import {lockTournament} from "./lock";
import {fillPlaces, reopenArrival, windowOf} from "./day";
import {loadSnapshot, loadSnapshots, Snapshot} from "./load";
import {tableKoloNames} from "@/app/_lib/tournamentStages";
import {adminView, cardView, entriesList, myEntryOf, myMatches, resultsView} from "./views";
import {ratingChangeOn} from "@/app/_lib/service/ratings/dayChange";

// Creating, changing, cancelling and deleting a tournament (the admin's Turniri), and what its pages read.

type Tx = Prisma.TransactionClient;

export const TOURNAMENT_NOT_FOUND = "Turnir ne postoji.";
export {NOT_YOUR_TOURNAMENT};
export const STARTED_LOCKED = "Turnir je počeo: datum se više ne mijenja.";

const dateValue = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const blankToNull = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

function fields(r: TournamentRequest) {
  return {
    tournament_name: r.name.trim(),
    date: dateValue(r.date),
    gathering_time: blankToNull(r.gathering_time),
    start_time: blankToNull(r.start_time),
    location_id: r.location_id ?? null,
    rounds: r.rounds,
    matches_per_round: r.matches_per_round,
    declarations: r.declarations,
    score_threshold: r.score_threshold,
    match_end: r.match_end,
    max_teams: r.max_teams,
    entry_fee: r.entry_fee,
    rules_url: blankToNull(r.rules_url),
    game_minutes: r.game_minutes,
    auto_publish: r.auto_publish,
    open_signups: r.open_signups,
    hide_entries: r.hide_entries,
    organizer_phone: normalizePhone(r.organizer_phone),
  };
}

// Refuses a format that doesn't go with the tournament's Broj kola and Najveći broj ekipa, nor with its Prijave tijekom
// cijelog turnira (only Švicarac) and Automatska kola (not with a repasaž). The request is checked by
// TournamentRequestValidation already; this holds for whatever calls the service, and for a form that sends no format
// (checked against the tournament's).
export const STAGED_ROUNDS_LOCKED = "Turnir je počeo: kod Švicarca + playoff broj kola se više ne mijenja.";

function assertFormat(format: FormatSettings, r: Pick<TournamentRequest, "rounds" | "max_teams" | "open_signups" | "auto_publish">) {
  const wrong = Object.values(formatErrors(format, {rounds: r.rounds, maxTeams: r.max_teams, openSignups: r.open_signups, autoPublish: r.auto_publish}))[0];
  if (wrong) throw new InvalidResultError(wrong);
}

async function savePrizes(tx: Tx, tournamentId: number, prizes: TournamentRequest["prizes"]) {
  await tx.tournamentPrize.deleteMany({where: {tournament_id: tournamentId}});
  if (prizes.length === 0) return;
  await tx.tournamentPrize.createMany({
    data: prizes.map((p, i) => ({tournament_id: tournamentId, place: i + 1, prize: p.prize.trim(), description: (p.description ?? "").trim()})),
  });
}

// Novi turnir: it is published at once, with sign-ups open. The organizer's phone is required. Without a format it is
// Švicarac.
export async function createTournament(request: TournamentRequest, createdBy: number): Promise<number> {
  if (!normalizePhone(request.organizer_phone)) throw new InvalidResultError(ORGANIZER_PHONE_REQUIRED);
  const format = formatOfRequest(request) ?? SWISS_SETTINGS;
  assertFormat(format, request);
  return prisma.$transaction(async (tx) => {
    // whose tournament it is, written once and never changed (ownership.ts)
    const t = await tx.tournament.create({data: {...fields(request), ...format, created_by: createdBy}, select: {tournament_id: true}});
    await savePrizes(tx, t.tournament_id, request.prizes);
    return t.tournament_id;
  }).catch(locationRefused);
}

// The tables of a Kolo not published yet (a draft), deleted with what hangs on them (a bye table's matches). above: only
// the drafts of Kolos after that one
export async function dropDrafts(tx: Tx, tournamentId: number, above = 0) {
  const drafts = await tx.round.findMany({
    where: {tournamentRounds: {some: {tournament_id: tournamentId}}, status: {not: "PUBLISHED"}, round_number: {gt: above}},
    select: {id: true},
  });
  if (drafts.length === 0) return;
  const ids = drafts.map((d) => d.id);
  await tx.ongoingMatch.deleteMany({where: {round_id: {in: ids}}});
  await tx.match.deleteMany({where: {round_id: {in: ids}}});
  await tx.round.deleteMany({where: {id: {in: ids}}});
}

// Podaci · Spremi promjene. Before the start everything changes (a lower limit sends the last teams to sign up to the
// waiting list, a higher one lets teams in, a new number of matches per table drops a Kolo 1 draft, which is made
// again). Once it has started, and after it is over, everything but the date: Partija po kolu and Vrijeme
// partije hold for the Kolos made from then on (the next Kolo's draft is made again), Broj kola goes down only to the
// Kolos already published (so the admin can end it early), and a higher limit lets confirmed waiting teams in. A
// phone once given can't be emptied. The format (DECISIONS 157): a request without one keeps the tournament's; once Kolo
// 1 is out the format, the playoff's size and the repasaž stay, and only the games of the playoff's matches change.
// Before Kolo 1, a Početak moved back into the future reopens Potvrda dolaska and the sign-ups (DECISIONS 162).
export async function updateTournament(id: number, request: TournamentRequest): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockTournament(tx, id);
    const t = await tx.tournament.findUnique({where: {tournament_id: id}});
    if (!t) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
    if (t.cancelled_at) throw new InvalidResultError("Turnir je otkazan.");
    const next = fields(request);
    if (t.organizer_phone && !next.organizer_phone) throw new InvalidResultError(ORGANIZER_PHONE_REQUIRED);
    const before = formatSettingsOf(t);
    const format = formatOfRequest(request) ?? before;
    assertFormat(format, next);
    if (t.started_at && lockedFormatChanged(before, format)) throw new InvalidResultError(FORMAT_LOCKED);

    if (t.started_at) {
      if (next.date.getTime() !== t.date.getTime()) throw new InvalidResultError(STARTED_LOCKED);
      // the next Kolo's draft is made again with the new format (Partija po kolu, Zvanja, Igra se do, Kraj partije)
      const rules = (x: {matches_per_round: number; declarations: boolean; score_threshold: number; match_end: string}) =>
        `${x.matches_per_round}/${x.declarations}/${x.score_threshold}/${x.match_end}`;
      if (rules(next) !== rules(t)) await dropDrafts(tx, id);
      // Švicarac + playoff keeps its Broj kola once started (its drops and playoff are planned from it), and a waiting
      // playoff round is made again with the games its matches have now (DECISIONS 168)
      if (format.format === "SWISS_PLAYOFF") {
        if (next.rounds !== t.rounds) throw new InvalidResultError(STAGED_ROUNDS_LOCKED);
        if (format.playoff_best_of.join() !== before.playoff_best_of.join() || format.third_place_best_of !== before.third_place_best_of) await dropDrafts(tx, id);
      }
      const published = await tx.round.aggregate({
        _max: {round_number: true},
        where: {tournamentRounds: {some: {tournament_id: id}}, status: "PUBLISHED"},
      });
      const played = published._max.round_number ?? 0;
      if (next.rounds < played) throw new InvalidResultError(publishedKolaError(played));
      // a draft of a Kolo the tournament no longer has goes (it would be published as a Kolo past the last)
      if (next.rounds < t.rounds) await dropDrafts(tx, id, next.rounds);
    } else {
      if (next.matches_per_round !== t.matches_per_round) await dropDrafts(tx, id);
      const drafts = {tournamentRounds: {some: {tournament_id: id}}, status: {not: "PUBLISHED" as const}};
      if (next.date.getTime() !== t.date.getTime()) await tx.round.updateMany({where: drafts, data: {round_date: next.date}});
      if (next.declarations !== t.declarations) await tx.round.updateMany({where: drafts, data: {declarations: next.declarations}});
      if (next.score_threshold !== t.score_threshold) await tx.round.updateMany({where: drafts, data: {score_threshold: next.score_threshold}});
      if (next.match_end !== t.match_end) await tx.round.updateMany({where: drafts, data: {match_end: next.match_end}});
    }

    // Otvorene prijave switched off while the tournament is played: the sign-ups close with it, because a started
    // tournament may not keep them open (Tournament_started_check) — the row would be refused by the database
    const closes = signUpsCloseWithSwitch({started: t.started_at != null, registrationsOpen: t.registrations_open, openSignupsAfter: next.open_signups});
    await tx.tournament.update({where: {tournament_id: id}, data: {...next, ...format, ...(closes && {registrations_open: false})}});
    await savePrizes(tx, id, request.prizes);
    // the start time's switch ran (a date already past was saved), and Početak is ahead again: it is undone (DECISIONS 162)
    const arrival = windowOf(next);
    if (!t.started_at && t.arrival_closed_at && arrival && Date.now() < arrival.closes.getTime()) {
      await reopenArrival(tx, id, next.date.getTime() !== t.date.getTime());
      await applyLimit(tx, id, next.max_teams);
    } else if (next.max_teams !== t.max_teams) {
      if (!t.started_at && !t.arrival_closed_at) await applyLimit(tx, id, next.max_teams);
      else await fillPlaces(tx, id, next.max_teams);
    }
  }).catch(locationRefused);
}

// Puts the entries right for the limit (rebalance)
export async function applyLimit(tx: Tx, tournamentId: number, maxTeams: number | null) {
  const entries = await tx.tournamentTeam.findMany({where: {tournament_id: tournamentId}, select: {team_id: true, status: true, registered_at: true}});
  const changes = rebalance(entries.map((e) => ({teamId: e.team_id, status: e.status, registeredAt: e.registered_at})), maxTeams);
  for (const c of changes) {
    await tx.tournamentTeam.update({where: {tournament_id_team_id: {tournament_id: tournamentId, team_id: c.teamId}}, data: {status: c.status}});
  }
}

// Otkaži: it stays in the list as Otkazan (who cancelled it and when); the teams signed up get no notice. Only before it
// starts.
export async function cancelTournament(id: number, by: number | null = null): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockTournament(tx, id);
    const t = await tx.tournament.findUnique({where: {tournament_id: id}, select: {started_at: true, cancelled_at: true}});
    if (!t) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
    if (t.started_at) throw new InvalidResultError("Turnir je već počeo i ne može se otkazati.");
    if (t.cancelled_at) return;
    await dropDrafts(tx, id);
    await tx.tournament.update({where: {tournament_id: id}, data: {cancelled_at: new Date(), cancelled_by: by, registrations_open: false}});
  });
}

// Vrati turnir: a cancelled tournament (by mistake, or put off) is back among the upcoming ones with its sign-ups open
// again; its teams and waiting list are as they were. A second tap finds it back and changes nothing.
export async function restoreTournament(id: number): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockTournament(tx, id);
    const t = await tx.tournament.findUnique({where: {tournament_id: id}, select: {cancelled_at: true}});
    if (!t) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
    if (!t.cancelled_at) return;
    await tx.tournament.update({where: {tournament_id: id}, data: {cancelled_at: null, cancelled_by: null, registrations_open: true}});
  });
}

// Obriši: the tournament and its sign-ups are gone. Only before it starts.
export async function deleteTournament(id: number): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockTournament(tx, id);
    const t = await tx.tournament.findUnique({where: {tournament_id: id}, select: {started_at: true}});
    if (!t) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
    if (t.started_at) throw new InvalidResultError("Turnir se može obrisati samo prije početka.");
    await dropDrafts(tx, id);
    await tx.tournament.delete({where: {tournament_id: id}});
  });
}

// ---------- reading ----------

// The tournaments the lists show (newest date first)
async function tournamentIds(where?: Prisma.TournamentWhereInput): Promise<number[]> {
  const rows = await prisma.tournament.findMany({where, orderBy: [{date: "desc"}, {tournament_id: "desc"}], select: {tournament_id: true}, take: 200});
  return rows.map((r) => r.tournament_id);
}

// Početna · Turniri, Nadolazeći turniri, Završeni turniri (a visitor too)
export async function listTournaments(viewer: Viewer | null): Promise<TournamentCard[]> {
  const snapshots = await loadSnapshots(await tournamentIds(), viewer);
  return snapshots.map((s) => cardView(s, viewer));
}

// The admin's Turniri list: an admin sees every tournament, an organizer only the ones they made ("moji turniri")
export async function listAdminTournaments(viewer: Viewer): Promise<TournamentCard[]> {
  const mine = ownTournamentFilter(viewer);
  const ids = await tournamentIds(mine ?? undefined);
  const snapshots = await loadSnapshots(ids, viewer);
  return snapshots.map((s) => cardView(s, viewer));
}

async function snapshotOrThrow(id: number, viewer: Viewer | null): Promise<Snapshot> {
  const s = await loadSnapshot(id, viewer);
  if (!s) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
  return s;
}

// The viewer's teams for the sign-up sheet, and why one can't sign up
async function myTeams(s: Snapshot, viewer: Viewer): Promise<MyTeamOption[]> {
  const teams = await prisma.team.findMany({
    where: {teamPlayers: {some: {player_id: viewer.id}}},
    orderBy: {team_name: "asc"},
    select: {
      team_id: true,
      team_name: true,
      teamPlayers: {select: {player: {select: {id: true, first_name: true, last_name: true, active: true, deleted_at: true}}}},
    },
  });
  const [teamPhotos, playerPhotos] = await Promise.all([
    teamPhotoUrls(viewer, teams.map((t) => t.team_id)),
    playerPhotoUrls(viewer, teams.flatMap((t) => t.teamPlayers.map((tp) => tp.player.id))),
  ]);
  const entryOf = new Map(s.entries.map((e) => [e.team_id, e]));
  // Zabrana prijava: a team that is banned, or has a banned player, is shown greyed and can't be picked
  const bans = await activeBans({teamIds: teams.map((t) => t.team_id), playerIds: Array.from(new Set(teams.flatMap((t) => t.teamPlayers.map((tp) => tp.player.id))))});
  return teams.map((team) => {
    const players = team.teamPlayers.map((tp) => tp.player).filter((p) => p.deleted_at == null);
    const entry = entryOf.get(team.team_id);
    const others = s.entries.filter((e) => e.team_id !== team.team_id).map((e) => ({teamId: e.team_id, playerIds: e.players.map((p) => p.id)}));
    const taken = playersInOtherEntries(players.map((p) => p.id), others);
    let reason: string | null = null;
    const teamBan = bans.teams.get(team.team_id) ?? players.map((p) => bans.players.get(p.id)).find((b) => b != null) ?? null;
    if (!entry) {
      if (teamBan) reason = teamBan.until ? `Zabrana prijava do ${banDay(teamBan.until)}` : "Trajna zabrana prijava";
      else if (players.filter((p) => p.active).length < 2) reason = "Ekipa treba barem dva igrača s računom.";
      else if (taken.length > 0) {
        const who = players.find((p) => p.id === taken[0])!;
        const where = s.entries.find((e) => e.players.some((p) => p.id === who.id))!;
        reason = who.id === viewer.id ? `Već si prijavljen s ekipom ${where.team_name}.` : `${displayName(who)} je već prijavljen s ekipom ${where.team_name}.`;
      }
    }
    return {
      team_id: team.team_id,
      team_name: team.team_name,
      photo_url: teamPhotos.get(team.team_id) ?? null,
      players: players
        .map((p) => ({id: p.id, name: displayName(p), photo_url: playerPhotos.get(p.id) ?? null, me: p.id === viewer.id}))
        .sort((a, b) => Number(b.me) - Number(a.me) || a.name.localeCompare(b.name, "hr")),
      entry: entry?.status ?? null,
      reason,
      ban_until: teamBan ? (teamBan.until ?? "") : null,
    };
  });
}

// The viewer's team's latest table decided without play (Nedolazak za stol: Pobjeda bez igre, Isključeni ste)
function myLastTable(s: Snapshot, viewer: Viewer | null): MyLastTable | null {
  const mine = myEntryOf(s, viewer);
  if (!mine) return null;
  const table = s.tables
    .filter((t) => t.status === "PUBLISHED" && (t.team1_id === mine.team_id || t.team2_id === mine.team_id) && (t.attendance === "NO_SHOW" || t.attendance === "SKIPPED"))
    .sort((a, b) => b.kolo - a.kolo)[0];
  if (!table || !table.attendance_at) return null;
  const first = table.team1_id === mine.team_id;
  const opponentId = first ? table.team2_id : table.team1_id;
  return {
    round_id: table.id,
    kolo: table.kolo,
    kolo_name: tableKoloNames({...formatSettingsOf(s.tournament), rounds: s.tournament.rounds}, table.kolo, table.bracket_slot).name,
    table_number: table.table_number,
    attendance: table.attendance as "NO_SHOW" | "SKIPPED",
    won: table.attendance === "NO_SHOW" && table.attendance_team_id === mine.team_id,
    opponent: teamLabel(opponentId, s.teams.get(opponentId)?.name ?? ""),
    at: table.attendance_at.toISOString(),
    matches: table.matches.map((m) => (first ? [m.score1, m.score2] : [m.score2, m.score1]) as [number, number]),
  };
}

// Vaš rezultat: the viewer's team's place and record once it is over, and the viewer's rating over the tournament's day
async function myResult(s: Snapshot, viewer: Viewer | null): Promise<MyResult | null> {
  const mine = myEntryOf(s, viewer);
  if (!viewer || !mine || mine.status !== "REGISTERED" || s.phase !== "finished") return null;
  const index = s.standings.findIndex((r) => r.team_id === mine.team_id);
  if (index < 0) return null;
  const row = s.standings[index];
  const history = await prisma.playerRatingHistory.findUnique({
    where: {player_id_night: {player_id: viewer.id, night: s.tournament.date}},
    select: {rating: true, change: true},
  });
  const ids = new Set(s.tables.filter((t) => t.status === "PUBLISHED").flatMap((t) => t.lineup.filter((l) => l.team_id === mine.team_id).map((l) => l.player_id)));
  const played = mine.players.filter((p) => ids.has(p.id)).map((p) => p.name);
  return {
    place: index + 1,
    of: s.standings.length,
    team_id: mine.team_id,
    team_name: mine.team_name,
    players: played.length > 0 ? played : mine.players.map((p) => p.name),
    wins: row.totals.wins,
    draws: row.totals.draws,
    losses: row.totals.losses,
    rating: history ? {before: history.rating - history.change, after: history.rating, change: history.change} : null,
  };
}

// The tournament page (public: a visitor sees it without the ratings, photos and sign-up)
export async function getTournamentDetail(id: number, viewer: Viewer | null): Promise<TournamentDetail> {
  const s = await snapshotOrThrow(id, viewer);
  const t = s.tournament;
  const [teams, result, bans] = await Promise.all([
    // Prijavi ekipu: before the start as ever, and all through a tournament with Otvorene prijave (DECISIONS #88)
    viewer && signUpsOpenNow({phase: s.phase, registrationsOpen: t.registrations_open, openSignups: t.open_signups, lastKoloMade: lastKoloMade(s.kolos, t.rounds)})
      ? myTeams(s, viewer)
      : Promise.resolve([]),
    myResult(s, viewer),
    viewer ? activeBans({playerIds: [viewer.id]}) : Promise.resolve(null),
  ]);
  const myBan = viewer ? (bans?.players.get(viewer.id) ?? null) : null;
  return {
    ...cardView(s, viewer),
    rules_url: t.rules_url,
    prizes: t.prizes.map((p) => ({place: p.place, prize: p.prize, description: p.description})),
    entries: entriesList(s, viewer),
    my_teams: teams,
    my_matches: myMatches(s, viewer),
    my_result: result,
    cancelled: t.cancelled_at != null,
    organizer_phone: viewer ? t.organizer_phone : null,
    my_ban: myBan ? {until: myBan.until} : null,
    my_last_table: myLastTable(s, viewer),
  };
}

// Poredak i rezultati (public)
export async function getTournamentResults(id: number, viewer: Viewer | null): Promise<TournamentResults> {
  const s = await snapshotOrThrow(id, viewer);
  const view = resultsView(s, viewer);
  // Početna's Kraj turnira: the viewer's rating change over the day, for a viewer whose team is in it
  if (viewer && view.my_team_id != null) view.my_rating_change = await ratingChangeOn(viewer.id, s.tournament.date);
  return view;
}

// Upravljanje turnirom. Only whoever runs this tournament reads it: an admin any tournament, an organizer the one they
// made (DECISIONS #86). The snapshot already holds the row, so the check costs nothing.
export async function getAdminTournament(id: number, viewer: Viewer): Promise<AdminTournament> {
  const s = await snapshotOrThrow(id, viewer);
  if (!canManageTournament(viewer, s.tournament)) throw new ForbiddenError(NOT_YOUR_TOURNAMENT);
  const view = adminView(s, viewer);
  // the Zabrana tag beside each team in Prijave and on the waiting list (DECISIONS 145)
  const removed = await removedEntries(id);
  const bans = await teamPlayBans([...s.entries.map((e) => e.team_id), ...removed.map((r) => r.team_id)]);
  const withBan = <T extends {team_id: number}>(e: T) => ({...e, ban: bans.get(e.team_id) ?? null});
  return {...view, entries: view.entries.map(withBan), waiting_list: view.waiting_list.map(withBan), removed: removed.map(withBan)};
}

// Obrisane prijave (DECISIONS 148): the teams taken off before the start, the latest first, with their players
async function removedEntries(tournamentId: number): Promise<RemovedEntryView[]> {
  const rows = await prisma.tournamentRemovedEntry.findMany({
    where: {tournament_id: tournamentId},
    orderBy: [{removed_at: "desc"}, {team_id: "asc"}],
    select: {
      team_id: true,
      removed_at: true,
      by_admin: true,
      team: {select: {team_name: true, teamPlayers: {select: {player: {select: {id: true, first_name: true, last_name: true, username: true, deleted_at: true}}}}}},
    },
  });
  return rows.map((r) => ({
    team_id: r.team_id,
    team_name: r.team.team_name,
    players: r.team.teamPlayers
      .map((tp) => tp.player)
      .filter((p) => p.deleted_at == null)
      .map((p) => ({id: p.id, name: displayName(p), photo_url: null, username: p.username}))
      .sort((a, b) => a.name.localeCompare(b.name, "hr")),
    removed_at: r.removed_at.toISOString(),
    by_admin: r.by_admin,
  }));
}
