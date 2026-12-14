import {Prisma} from "@prisma/client";
import {prisma} from "@/app/_lib/prisma";
import {leagueClock, leagueNightString} from "@/app/_lib/dates";
import {effectiveTime} from "@/app/_lib/nights";
import {arrivalEffect, asksAdmin, isHere, LeagueArrivalAction, lastRoundOut, leagueArrivalPhase, leagueArrivalWindow, LeagueArrivalWindow, nightPlayedOut, notHereRefusal, novoKoloClosed, novoKoloNight, NovoKoloNight, placeKolos} from "@/app/_lib/leagueArrival";
import {isSlot, Slot} from "@/app/_lib/locations";
import {LeagueArrivals, LeagueArrivalTimes, LeagueArrivalView, MyLeagueArrival} from "@/app/_interfaces/leagueArrival";
import {displayName} from "@/app/_lib/players/names";
import {Viewer} from "@/app/_lib/players/privacy";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import {NotFoundError} from "@/app/_lib/service/admin/tables";
import {isByeTeam} from "@/app/_lib/bye";
import {NO_LIST_ERROR, OFF_LIST_ERROR} from "@/app/_lib/nightList";
import {assertOnNightList, offNightList} from "@/app/_lib/service/league/nightList";

// Potvrda dolaska in the league (DECISIONS #73): Tu smo on a night of the league that has a start time, from half an
// hour before it until 08:00; Ipak otkazujemo before the start and Odlazimo after it; and the admin's Potvrdi dolazak,
// Otišli and Vrati ekipu in Novo kolo, on any night of any league (DECISIONS 146): a Kolo is made only of the teams
// that are here, and not a team off the list of a night for selected teams (Bela's DECISIONS 147). On a night played at
// two places (DECISIONS #98) only a team that Podjela put at one of them can come, and each place counts its own Kola.

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;

// pg_advisory_xact_lock(ARRIVAL_LOCK, leagueId): one arrival change of a league at a time. The two-number form never
// meets the league's one-number lock, which round creation holds while it pairs. Objavi (publishNight) takes both, the
// league's first, so a team's Ipak otkazujemo or Odlazimo comes before or after it, never in the middle; nothing takes
// them the other way round.
const ARRIVAL_LOCK = 7301;
export const lockArrivals = (tx: Tx, leagueId: number) => tx.$executeRaw`SELECT pg_advisory_xact_lock(${ARRIVAL_LOCK}::int, ${leagueId}::int)`;

const nightValue = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const timesOf = (w: LeagueArrivalWindow): LeagueArrivalTimes => ({opens: w.opens.toISOString(), start: w.start.toISOString(), closes: w.closes.toISOString()});

// Tonight's night of the league (YYYY-MM-DD) and its window; window null when the night has no start time; null when
// the league doesn't play tonight
export async function tonightOf(leagueId: number, now = new Date(), db: Db = prisma): Promise<{night: string; window: LeagueArrivalWindow | null} | null> {
  const night = leagueNightString(now);
  const row = await db.leagueNight.findUnique({
    where: {league_id_night: {league_id: leagueId, night: nightValue(night)}},
    select: {start_time: true, gathering_time: true, league: {select: {start_time: true, gathering_time: true}}},
  });
  if (!row) return null;
  return {night, window: leagueArrivalWindow(night, effectiveTime(row.start_time, row.league.start_time), effectiveTime(row.gathering_time, row.league.gathering_time))};
}

// Novo kolo's night (DECISIONS 153): tonight's when it is in Datumi, else the league's next night there, and when Novo
// kolo opens (with that night's Okupljanje); a league with no night in Datumi from tonight on is open any night (146)
export async function novoKoloOf(leagueId: number, now = new Date(), db: Db = prisma): Promise<NovoKoloNight> {
  const tonight = leagueNightString(now);
  const row = await db.leagueNight.findFirst({
    where: {league_id: leagueId, night: {gte: nightValue(tonight)}},
    orderBy: {night: "asc"},
    select: {night: true, start_time: true, gathering_time: true, league: {select: {start_time: true, gathering_time: true}}},
  });
  const planned = row
    ? (() => {
        const night = row.night.toISOString().slice(0, 10);
        return {night, window: leagueArrivalWindow(night, effectiveTime(row.start_time, row.league.start_time), effectiveTime(row.gathering_time, row.league.gathering_time))};
      })()
    : null;
  return novoKoloNight(tonight, planned, now);
}

// The admin's Potvrdi dolazak, Otišli, Vrati ekipu and Kreiraj kolo wait for the night's Okupljanje (DECISIONS 153, 154),
// saying when it is; Dodaj and Makni don't. The API routes ask it (the e2e seed confirms teams through the services at
// any hour).
export async function assertNovoKoloOpen(leagueId: number, now = new Date(), db: Db = prisma): Promise<void> {
  const nk = await novoKoloOf(leagueId, now, db);
  if (!nk.opens) return;
  throw new InvalidResultError(novoKoloClosed(nk.night, nk.opens, nk.night === leagueNightString(now), nk.window != null).refusal);
}

const teamKey = (leagueId: number, teamId: number) => `${leagueId}|${teamId}`;
const placeKey = (leagueId: number, slot: Slot | null) => `${leagueId}|${slot ?? 0}`;

// Liga na dvije lokacije: the leagues whose night is played at two places, and each team's place there ("league_id|
// team_id" → 1 or 2; a team without one isn't assigned yet). A one-place night has no places of teams.
async function tonightPlaces(entries: {league_id: number; team_id: number}[], night: string, db: Db): Promise<{two: Set<number>; slots: Map<string, Slot>}> {
  const leagueIds = Array.from(new Set(entries.map((e) => e.league_id)));
  if (leagueIds.length === 0) return {two: new Set(), slots: new Map()};
  const twoPlace = await db.leagueNight.findMany({
    where: {league_id: {in: leagueIds}, night: nightValue(night), second_location_id: {not: null}},
    select: {league_id: true},
  });
  const two = new Set(twoPlace.map((n) => n.league_id));
  const asked = entries.filter((e) => two.has(e.league_id));
  const rows = asked.length
    ? await db.leagueNightTeam.findMany({where: {night: nightValue(night), OR: asked.map((e) => ({league_id: e.league_id, team_id: e.team_id}))}, select: {league_id: true, team_id: true, slot: true}})
    : [];
  return {two, slots: new Map(rows.flatMap((r) => (isSlot(r.slot) ? [[teamKey(r.league_id, r.team_id), r.slot] as [string, Slot]] : [])))};
}

// Where the night's rounds stand against its Broj kola (the night's own, or the league's Kola po večeri; #94).
// lastRound, as "league_id|slot" (0: a one-place night, counting every round of the league that night): the place's last
// round is published, so Tu smo can't bring a team in there any more; each place of a two-place night counts its own
// rounds. over, league ids: that many rounds are finished (every table closed) at every place of the night, so the
// night is over for Potvrda dolaska before 08:00; a two-place night is over only when both places have played theirs.
// koloOut, as "league_id|slot": a Kolo is published at the place tonight (Bela's DECISIONS 119: then Odlazimo leaves)
type NightRounds = {lastRound: Set<string>; over: Set<number>; koloOut: Set<string>};

async function nightRounds(places: {league_id: number; slot: Slot | null}[], night: string, db: Db): Promise<NightRounds> {
  const ids = Array.from(new Set(places.map((p) => p.league_id)));
  if (ids.length === 0) return {lastRound: new Set(), over: new Set(), koloOut: new Set()};
  const [leagues, tables] = await Promise.all([
    db.league.findMany({
      where: {league_id: {in: ids}},
      select: {league_id: true, rounds_per_night: true, nights: {where: {night: nightValue(night)}, select: {rounds_per_night: true, second_location_id: true}}},
    }),
    db.leagueRound.findMany({
      where: {league_id: {in: ids}, round: {round_date: nightValue(night), status: "PUBLISHED"}},
      select: {league_id: true, round: {select: {round_number: true, location_slot: true, open: true}}},
    }),
  ]);
  // a place's Kolos published and finished (slot null: every round of the league that night; the same count Dnevni
  // poredak's tonightOver reads)
  const at = (leagueId: number, slot: Slot | null) => placeKolos(tables.filter((t) => t.league_id === leagueId).map((t) => t.round), slot);
  const planned = new Map(leagues.map((l) => [l.league_id, l.nights[0]?.rounds_per_night ?? l.rounds_per_night]));
  const lastRound = new Set<string>();
  const koloOut = new Set<string>();
  for (const p of places) {
    const {published} = at(p.league_id, p.slot);
    if (lastRoundOut(published, planned.get(p.league_id) ?? Number.MAX_SAFE_INTEGER)) lastRound.add(placeKey(p.league_id, p.slot));
    if (published > 0) koloOut.add(placeKey(p.league_id, p.slot));
  }
  const over = new Set<number>();
  for (const l of leagues) {
    const slots: (Slot | null)[] = l.nights[0]?.second_location_id != null ? [1, 2] : [null];
    if (slots.every((slot) => {
      const {published, finished} = at(l.league_id, slot);
      return nightPlayedOut(finished, planned.get(l.league_id)!, published);
    })) over.add(l.league_id);
  }
  return {lastRound, over, koloOut};
}

// The leagues whose night has played its Broj kola at every place (DECISIONS 104): a one-place night counts every table
// of the league that night, a two-place night needs both places. A league's season ends
// with it when that night is its last (service/league/ended.ts). Treseta: nightRounds' `over` already needs every place
// of the night to have played the night's Broj kola.
export async function nightsPlayedOut(leagueIds: number[], night: string, db: Db = prisma): Promise<Set<number>> {
  if (leagueIds.length === 0) return new Set();
  const {over} = await nightRounds(leagueIds.map((id) => ({league_id: id, slot: null})), night, db);
  return new Set(leagueIds.filter((id) => over.has(id)));
}

// Tu smo refused: the night has two places and the team isn't at either yet
export const NO_PLACE_ERROR = "Večeras se igra na dvije lokacije, a vaša ekipa još nije raspoređena. Javi se adminu.";

const arrivalSelect = {
  league_id: true,
  team_id: true,
  arrived_at: true,
  by_admin: true,
  left_at: true,
  left_by_admin: true,
  arriver: {select: {first_name: true, last_name: true}},
} as const;
type ArrivalRow = Prisma.LeagueArrivalGetPayload<{select: typeof arrivalSelect}>;

function view(r: ArrivalRow): LeagueArrivalView {
  return {
    here: isHere(r),
    arrived_at: r.arrived_at.toISOString(),
    by: r.arriver ? displayName(r.arriver) : null,
    by_admin: r.by_admin,
    left_at: r.left_at?.toISOString() ?? null,
    left_by_admin: r.left_by_admin,
  };
}

// Početna · Večeras for the player's teams whose league plays tonight with Potvrda dolaska (start and gathering: the
// night's Početak and Okupljanje, "HH:MM"): the window and the team's arrival. Keyed "league_id|team_id"; a night that
// is over (08:00, or its Broj kola finished at every place) isn't in it.
export async function myTonight(
  entries: {league_id: number; team_id: number; start: string | null; gathering?: string | null}[],
  now = new Date(),
  db: Db = prisma
): Promise<Map<string, MyLeagueArrival>> {
  const night = leagueNightString(now);
  const open = entries
    .map((e) => ({...e, window: leagueArrivalWindow(night, e.start, e.gathering)}))
    .filter((e): e is typeof e & {window: LeagueArrivalWindow} => e.window != null && leagueArrivalPhase(e.window, now) !== "over");
  if (open.length === 0) return new Map();
  const places = await tonightPlaces(open, night, db);
  const slotOf = (e: {league_id: number; team_id: number}) => places.slots.get(teamKey(e.league_id, e.team_id)) ?? null;
  const state = await nightRounds(open.map((e) => ({league_id: e.league_id, slot: slotOf(e)})), night, db);
  const playing = open.filter((e) => !state.over.has(e.league_id));
  if (playing.length === 0) return new Map();
  const rows = await db.leagueArrival.findMany({
    where: {night: nightValue(night), OR: playing.map((e) => ({league_id: e.league_id, team_id: e.team_id}))},
    select: arrivalSelect,
  });
  const arrivals = new Map(rows.map((r) => [teamKey(r.league_id, r.team_id), r]));
  return new Map(
    playing.map((e) => {
      const row = arrivals.get(teamKey(e.league_id, e.team_id));
      const slot = slotOf(e);
      const card: MyLeagueArrival = {
        night,
        ...timesOf(e.window),
        arrival: row ? view(row) : null,
        last_round: state.lastRound.has(placeKey(e.league_id, slot)),
        two_places: places.two.has(e.league_id),
        slot,
      };
      return [teamKey(e.league_id, e.team_id), card];
    })
  );
}

// A player's button for one of their teams tonight: Tu smo (confirm), or Ipak otkazujemo before the start and Odlazimo
// after it (leave). Any of the team's players presses it for the whole team. On a night with two places only a team
// that Podjela put at one of them can press Tu smo. Answers with the team's card.
export async function teamArrivalAction(leagueId: number, teamId: number, viewer: Viewer, action: LeagueArrivalAction): Promise<MyLeagueArrival> {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    await lockArrivals(tx, leagueId);
    const member = await tx.leagueTeam.count({where: {league_id: leagueId, team_id: teamId, team: {teamPlayers: {some: {player_id: viewer.id}}}}});
    if (member === 0) throw new NotFoundError("Tvoja ekipa nije u ovoj ligi.");
    const tonight = await tonightOf(leagueId, now, tx);
    if (!tonight) throw new InvalidResultError("Večeras se ova liga ne igra.");
    if (!tonight.window) throw new InvalidResultError("Večer nema vrijeme početka, pa nema ni potvrde dolaska.");
    const night = nightValue(tonight.night);
    const key = {league_id_night_team_id: {league_id: leagueId, night, team_id: teamId}};
    const row = await tx.leagueArrival.findUnique({where: key, select: {left_at: true}});
    const places = await tonightPlaces([{league_id: leagueId, team_id: teamId}], tonight.night, tx);
    const slot = places.slots.get(teamKey(leagueId, teamId)) ?? null;
    const rounds = await nightRounds([{league_id: leagueId, slot}], tonight.night, tx);
    // a night whose Broj kola are all finished (at every place) is over, as at 08:00
    const phase = rounds.over.has(leagueId) ? "over" : leagueArrivalPhase(tonight.window, now);
    const lastRound = action === "confirm" && rounds.lastRound.has(placeKey(leagueId, slot));
    // a Kolo out at the team's place: the night has begun for it, so Odlazimo leaves (Bela's DECISIONS 119)
    const effect = arrivalEffect(phase, action, isHere(row), lastRound, asksAdmin(places.two.has(leagueId), slot), rounds.koloOut.has(placeKey(leagueId, slot)));
    // a night for selected teams isn't shown to a team off its list (Bela's DECISIONS 147): only an old page asks
    if (effect === "arrive" && (await offNightList(leagueId, tonight.night, [teamId], tx)).length > 0) throw new InvalidResultError(OFF_LIST_ERROR);
    if (effect === "no_place") throw new InvalidResultError(NO_PLACE_ERROR);
    if (effect === "not_open") throw new InvalidResultError(`Potvrda dolaska otvara se u ${leagueClock(tonight.window.opens)}.`);
    if (effect === "over") throw new InvalidResultError("Večer je završila.");
    if (effect === "last_round") throw new InvalidResultError("Zadnje kolo večeri je već počelo: više se ne može uskočiti.");
    if (effect === "arrive") {
      const data = {arrived_at: now, arrived_by: viewer.id, by_admin: false, left_at: null, left_by_admin: false};
      await tx.leagueArrival.upsert({where: key, create: {league_id: leagueId, night, team_id: teamId, ...data}, update: data});
    } else if (effect === "withdraw") {
      await tx.leagueArrival.delete({where: key});
    } else if (effect === "leave") {
      await tx.leagueArrival.update({where: key, data: {left_at: now, left_by_admin: false}});
    }
    return myTonightFor(tx, leagueId, teamId, tonight.night, tonight.window);
  });
}

// Novo kolo and Skica (DECISIONS 121, 146): of these teams, the ones that aren't here tonight (no Tu smo nor Potvrdi
// dolazak, or it left), and those taken off the list of a night for selected teams (DECISIONS 147), whose arrival
// doesn't count. Only tonight's night asks, the one Novo kolo pairs the teams that are here on; on another night every
// team may play. The bye isn't a team that comes.
export async function notHereTonight(leagueId: number, night: string, teamIds: number[], db: Db = prisma, now = new Date()): Promise<number[]> {
  const ids = Array.from(new Set(teamIds.filter((id) => !isByeTeam(id))));
  if (ids.length === 0) return [];
  if (night !== leagueNightString(now)) return [];
  const [rows, off] = await Promise.all([
    db.leagueArrival.findMany({where: {league_id: leagueId, night: nightValue(night), team_id: {in: ids}}, select: {team_id: true, left_at: true}}),
    offNightList(leagueId, night, ids, db),
  ]);
  const byTeam = new Map(rows.map((r) => [r.team_id, r]));
  return ids.filter((id) => !isHere(byTeam.get(id)) || off.includes(id));
}

// Novo kolo refuses before it opens (DECISIONS 153), then a team off tonight's list (DECISIONS 147) and a team that isn't
// here tonight (DECISIONS 146), naming the teams, so a Kolo is made only of the teams the admin or their phones confirmed
export async function assertHereTonight(leagueId: number, teamIds: number[], db: Db = prisma, now = new Date()): Promise<void> {
  await assertNovoKoloOpen(leagueId, now, db);
  await assertOnNightList(leagueId, leagueNightString(now), teamIds, db);
  const gone = await notHereTonight(leagueId, leagueNightString(now), teamIds, db, now);
  if (gone.length === 0) return;
  const names = await db.team.findMany({where: {team_id: {in: gone}}, select: {team_name: true}});
  throw new InvalidResultError(notHereRefusal(names.map((t) => t.team_name)));
}

// The card of one team (after its button), read inside the button's transaction
async function myTonightFor(tx: Tx, leagueId: number, teamId: number, night: string, window: LeagueArrivalWindow): Promise<MyLeagueArrival> {
  const [row, places] = await Promise.all([
    tx.leagueArrival.findUnique({where: {league_id_night_team_id: {league_id: leagueId, night: nightValue(night), team_id: teamId}}, select: arrivalSelect}),
    tonightPlaces([{league_id: leagueId, team_id: teamId}], night, tx),
  ]);
  const slot = places.slots.get(teamKey(leagueId, teamId)) ?? null;
  const last = (await nightRounds([{league_id: leagueId, slot}], night, tx)).lastRound;
  return {night, ...timesOf(window), arrival: row ? view(row) : null, last_round: last.has(placeKey(leagueId, slot)), two_places: places.two.has(leagueId), slot};
}

// The admin's Novo kolo: its night (tonight's, or before it opens the next one in Datumi: DECISIONS 153) with its window
// (null: the night has no start time, or the league doesn't plan its nights, so only the admin confirms), its list, when
// Novo kolo opens and the arrival of every team that came. slot: on a night with two places, only the teams Podjela put
// at that place (a team that moved counts where it is now); on a one-place night it changes nothing.
export async function leagueArrivals(leagueId: number, now = new Date(), db: Db = prisma, slot?: Slot): Promise<LeagueArrivals> {
  const nk = await novoKoloOf(leagueId, now, db);
  const night = nk.night;
  const [rows, list] = await Promise.all([
    db.leagueArrival.findMany({where: {league_id: leagueId, night: nightValue(night)}, select: arrivalSelect}),
    db.leagueNight.findFirst({
      where: {league_id: leagueId, night: nightValue(night), selected_only: true},
      select: {selected_count: true, selected: {select: {team_id: true}, orderBy: {team_id: "asc"}}},
    }),
  ]);
  let shown = rows;
  if (slot != null) {
    const places = await tonightPlaces(rows, night, db);
    if (places.two.has(leagueId)) shown = rows.filter((r) => places.slots.get(teamKey(leagueId, r.team_id)) === slot);
  }
  return {
    night,
    window: nk.window ? timesOf(nk.window) : null,
    opens: nk.opens?.toISOString() ?? null,
    teams: Object.fromEntries(shown.map((r) => [r.team_id, view(r)])),
    list: list ? {team_ids: list.selected.map((s) => s.team_id), top: list.selected_count} : null,
  };
}

// The admin's buttons in Novo kolo, tonight in any league, also without a start time or a night in Datumi (DECISIONS
// 146): here marks the teams arrived (Potvrdi dolazak, Vrati ekipu; a team already here keeps its own Tu smo), not here
// takes them out of the next Kolo as if they had left (Otišli). Answers with the
// night's arrivals (slot: at that place, as leagueArrivals).
export async function setArrivals(leagueId: number, teamIds: number[], here: boolean, now = new Date(), slot?: Slot): Promise<LeagueArrivals> {
  const ids = Array.from(new Set(teamIds));
  await prisma.$transaction(async (tx) => {
    await lockArrivals(tx, leagueId);
    const inLeague = await tx.leagueTeam.count({where: {league_id: leagueId, team_id: {in: ids}}});
    if (inLeague !== ids.length) throw new InvalidResultError("Sve ekipe moraju biti iz ove lige.");
    if (here) await assertOnNightList(leagueId, leagueNightString(now), ids, tx);
    const night = nightValue(leagueNightString(now));
    const rows = await tx.leagueArrival.findMany({where: {league_id: leagueId, night, team_id: {in: ids}}, select: {team_id: true, left_at: true}});
    const byTeam = new Map(rows.map((r) => [r.team_id, r]));
    for (const teamId of ids) {
      const row = byTeam.get(teamId);
      const key = {league_id_night_team_id: {league_id: leagueId, night, team_id: teamId}};
      if (here) {
        if (isHere(row)) continue;
        const data = {arrived_at: now, arrived_by: null, by_admin: true, left_at: null, left_by_admin: false};
        await tx.leagueArrival.upsert({where: key, create: {league_id: leagueId, night, team_id: teamId, ...data}, update: data});
      } else if (isHere(row)) {
        await tx.leagueArrival.update({where: key, data: {left_at: now, left_by_admin: true}});
      }
    }
  });
  return leagueArrivals(leagueId, now, prisma, slot);
}

// Novo kolo's Dodaj and Makni (DECISIONS 147): these teams go on tonight's list or off it, also during the night (from the
// next Kolo; the tables already out stay). Only on a night for selected teams. A team taken off keeps its arrival,
// which counts again once it is back on. Answers with the night's arrivals (slot: as leagueArrivals).
export async function changeNightList(leagueId: number, teamIds: number[], on: boolean, now = new Date(), slot?: Slot): Promise<LeagueArrivals> {
  const ids = Array.from(new Set(teamIds));
  await prisma.$transaction(async (tx) => {
    // Objavi takes it too, so a Skica is published with the list before the change or after it
    await lockArrivals(tx, leagueId);
    // Novo kolo's night: before the Okupljanje on a day the league doesn't play, its next night (DECISIONS 154)
    const night = nightValue((await novoKoloOf(leagueId, now, tx)).night);
    const row = await tx.leagueNight.findUnique({where: {league_id_night: {league_id: leagueId, night}}, select: {selected_only: true}});
    if (!row?.selected_only) throw new InvalidResultError(NO_LIST_ERROR);
    const inLeague = await tx.leagueTeam.count({where: {league_id: leagueId, team_id: {in: ids}}});
    if (inLeague !== ids.length) throw new InvalidResultError("Sve ekipe moraju biti iz ove lige.");
    if (on) await tx.leagueNightSelected.createMany({data: ids.map((team_id) => ({league_id: leagueId, night, team_id})), skipDuplicates: true});
    else await tx.leagueNightSelected.deleteMany({where: {league_id: leagueId, night, team_id: {in: ids}}});
  });
  return leagueArrivals(leagueId, now, prisma, slot);
}
