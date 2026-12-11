import {LeagueNightAdd, LeagueNightRow, LeagueNightUpdate, MAX_NIGHTS_ERROR, NIGHT_HAS_ARRIVALS_ERROR, MOVE_TO_PAST_ERROR, NIGHT_TAKEN, PAST_NIGHT_ERROR, secondPlaceError} from "@/app/_interfaces/league";
import {leagueNightString} from "@/app/_lib/dates";
import {tonightOver} from "@/app/_lib/leagueArrival";
import {effectiveLocation, effectiveTime, LOCATION_SELECT, locationOf, MAX_NIGHTS, secondLocationOf} from "@/app/_lib/nights";
import {locationRefused} from "@/app/_lib/service/location/locations";
import {prisma} from "@/app/_lib/prisma";
import {deleteNightTables, lockLeague, NotFoundError} from "@/app/_lib/service/admin/tables";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import {Prisma} from "@prisma/client";
import {BYE_TEAM_ID} from "@/app/_lib/bye";
import {ONE_PLACE_ERROR} from "@/app/_lib/nightList";
import {saveNightSelection} from "@/app/_lib/service/league/nightList";

// League nights (Upravljanje ligom · Datumi): the nights a league plays. Raspored shows them to the players, and
// Burza igrača offers only these nights to a team that needs a substitute.

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
export const nightValue = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

// The nights that have published rounds in the given leagues, as "leagueId|YYYY-MM-DD" (a night with only a draft
// isn't played yet)
export async function playedNightKeys(leagueIds: number[]): Promise<Set<string>> {
  if (!leagueIds.length) return new Set();
  const rows = await prisma.$queryRaw<{league_id: number; night: Date}[]>`
      SELECT DISTINCT lr.league_id, r.round_date AS night
      FROM "LeagueRound" lr
               JOIN "Round" r ON r.id = lr.round_id
      WHERE lr.league_id IN (${Prisma.join(leagueIds)})
        AND r.round_date IS NOT NULL
        AND r.status = 'PUBLISHED'`;
  return new Set(rows.map((r) => `${r.league_id}|${isoDate(r.night)}`));
}

const LOCATION = {location: LOCATION_SELECT} as const;
// a night's places: its own first one and its second one
const NIGHT_PLACES = {location: LOCATION_SELECT, secondLocation: LOCATION_SELECT} as const;
// who plays it (Ekipe večeri, DECISIONS 147): every team, or the teams on its list
const NIGHT_SELECTION = {selected_only: true, selected_count: true, _count: {select: {selected: true}}} as const;
const selectionOf = (n: {selected_only: boolean; selected_count: number | null; _count: {selected: number}}) => ({
  selected_only: n.selected_only,
  selected: n.selected_only ? n._count.selected : null,
  selected_count: n.selected_count,
});

// A night's places as they will be saved are possible: a second place has a first one (the night's own or the
// league's) and isn't that same place
function checkSecondPlace(first: number | null, leagueFirst: number | null, second: number | null) {
  const error = secondPlaceError(first ?? leagueFirst, second);
  if (error) throw new InvalidResultError(error);
}

type TonightTable = {league_id: number; round_number: number | null; open: boolean; location_slot: number | null; team1_id: number; team2_id: number};

// Tonight's published tables of these leagues, as tonightOver reads them
// db: a transaction's client when read inside one (Burza's checks), else the shared client
type Db = Prisma.TransactionClient | typeof prisma;

async function tonightTables(leagueIds: number[], tonight: string, db: Db = prisma): Promise<TonightTable[]> {
  return db.$queryRaw<TonightTable[]>`
      SELECT lr.league_id, r.round_number, r.open, r.location_slot, r.team1_id, r.team2_id
      FROM "LeagueRound" lr
               JOIN "Round" r ON r.id = lr.round_id
      WHERE lr.league_id IN (${Prisma.join(leagueIds)})
        AND r.round_date = ${tonight}::DATE
        AND r.status = 'PUBLISHED'`;
}

// The places of tonight's two-place nights that have something tonight: a team Podjela put there, or a table of any
// status (a Skica too), by league
async function slotsInUse(leagueIds: number[], tonight: string, db: Db = prisma): Promise<Map<number, Set<number>>> {
  const used = new Map<number, Set<number>>();
  if (leagueIds.length === 0) return used;
  const rows = await db.$queryRaw<{league_id: number; slot: number}[]>`
      SELECT league_id, slot
      FROM "LeagueNightTeam"
      WHERE league_id IN (${Prisma.join(leagueIds)})
        AND night = ${tonight}::DATE
      UNION
      SELECT lr.league_id, r.location_slot AS slot
      FROM "LeagueRound" lr
               JOIN "Round" r ON r.id = lr.round_id
      WHERE lr.league_id IN (${Prisma.join(leagueIds)})
        AND r.round_date = ${tonight}::DATE
        AND r.location_slot IS NOT NULL`;
  for (const r of rows) {
    const league = Number(r.league_id);
    if (!used.has(league)) used.set(league, new Set());
    used.get(league)!.add(Number(r.slot));
  }
  return used;
}

type TonightNight = {rounds_per_night: number | null; two_places: boolean};

// A league's night tonight is played out (Bela's DECISIONS 104, tonightOver): every place has played the night's Broj
// kola (Treseta: both places play the same, BELA_SYNC.md · Lokacije), every table of it closed, and no Kolo beyond it is
// still on. A place of a two-place night with nothing at all tonight (no team placed there and no table, not even a
// Skica: Podjela put every team at the other) plays nothing, so the night ends with the place that plays (Bela's
// DECISIONS 115). night: tonight's row (null: none); leagueRounds: the league's Broj kola; used: the places in use
// tonight (slotsInUse), for a two-place night.
function playedOut(tables: TonightTable[], night: TonightNight | null, leagueRounds: number, used: Set<number> | undefined): boolean {
  const row = night && {planned_rounds: night.rounds_per_night ?? leagueRounds, two_places: night.two_places};
  if (row?.two_places) {
    const playing = [1, 2].filter((slot) => tables.some((t) => t.location_slot === slot) || used?.has(slot));
    if (playing.length === 1) return tonightOver(tables, row, playing[0]);
  }
  return tonightOver(tables, row, null);
}

// The leagues (of those given) whose night tonight is played out (playedOut). Before 08:00 that ends the night for
// Natjecanja (Uživo → Završeno) as Potvrda dolaska already ends it; at 08:00 the date does.
export async function tonightOverLeagues(leagueIds: number[], tonight: string = leagueNightString(), db: Db = prisma): Promise<Set<number>> {
  const over = new Set<number>();
  if (leagueIds.length === 0) return over;
  const [tables, leagues] = await Promise.all([
    tonightTables(leagueIds, tonight, db),
    db.league.findMany({
      where: {league_id: {in: leagueIds}},
      select: {league_id: true, rounds_per_night: true, nights: {where: {night: nightValue(tonight)}, select: {rounds_per_night: true, second_location_id: true}}},
    }),
  ]);
  const twoPlaces = leagues.filter((l) => l.nights[0]?.second_location_id != null).map((l) => l.league_id);
  const used = await slotsInUse(twoPlaces, tonight, db);
  for (const l of leagues) {
    const n = l.nights[0];
    const own = tables.filter((t) => Number(t.league_id) === l.league_id);
    if (playedOut(own, n ? {...n, two_places: n.second_location_id != null} : null, l.rounds_per_night, used.get(l.league_id))) over.add(l.league_id);
  }
  return over;
}

// How many rounds each night of a league has published, by "YYYY-MM-DD" (a night with only a draft isn't played yet)
async function publishedRounds(leagueId: number): Promise<Map<string, number>> {
  const rows = await prisma.$queryRaw<{night: Date; rounds: number}[]>`
      SELECT r.round_date AS night, COUNT(DISTINCT r.round_number)::int AS rounds
      FROM "LeagueRound" lr
               JOIN "Round" r ON r.id = lr.round_id
      WHERE lr.league_id = ${leagueId}
        AND r.round_date IS NOT NULL
        AND r.status = 'PUBLISHED'
      GROUP BY r.round_date`;
  return new Map(rows.map((r) => [isoDate(r.night), r.rounds]));
}

// How many teams are in for each night of a league (Tu smo, not left with Odlazimo), by "YYYY-MM-DD"
async function arrivalsByNight(leagueId: number): Promise<Map<string, number>> {
  const rows = await prisma.leagueArrival.groupBy({by: ["night"], where: {league_id: leagueId, left_at: null}, _count: {_all: true}});
  return new Map(rows.map((r) => [isoDate(r.night), r._count._all]));
}

// A league's nights in date order, each with its published rounds, the teams already in, when it starts and where it
// is played; null when the league doesn't exist
export async function listLeagueNights(leagueId: number): Promise<LeagueNightRow[] | null> {
  const league = await prisma.league.findUnique({
    where: {league_id: leagueId},
    select: {
      start_time: true,
      gathering_time: true,
      rounds_per_night: true,
      ...LOCATION,
      nights: {
        select: {night: true, start_time: true, gathering_time: true, rounds_per_night: true, ...NIGHT_SELECTION, ...NIGHT_PLACES},
        orderBy: {night: "asc"},
      },
    },
  });
  if (!league) return null;
  const [published, arrivals] = await Promise.all([publishedRounds(leagueId), arrivalsByNight(leagueId)]);
  // tonight's night, once a Kolo is out: is it played out? (its tables only: the night and the league are read above)
  const tonight = leagueNightString();
  const tonightRow = league.nights.find((n) => isoDate(n.night) === tonight) ?? null;
  const twoPlacesTonight = tonightRow?.secondLocation != null;
  const tables = (published.get(tonight) ?? 0) > 0 ? await tonightTables([leagueId], tonight) : [];
  const overTonight =
    tables.length > 0 &&
    playedOut(tables, tonightRow && {...tonightRow, two_places: twoPlacesTonight}, league.rounds_per_night, twoPlacesTonight ? (await slotsInUse([leagueId], tonight)).get(leagueId) : undefined);
  // the teams at tonight's tables (the bye isn't one), for Natjecanja · Uživo's "16 ekipa"; a night at two places has
  // none (the row names one place, the count would be both)
  const teamsTonight = twoPlacesTonight ? 0 : new Set(tables.flatMap((t) => [Number(t.team1_id), Number(t.team2_id)]).filter((id) => id !== BYE_TEAM_ID)).size;
  return league.nights.map((n) => {
    const date = isoDate(n.night);
    const rounds = published.get(date) ?? 0;
    return {
      date,
      played: rounds > 0,
      rounds,
      start_time: n.start_time,
      time: effectiveTime(n.start_time, league.start_time),
      gathering_time: n.gathering_time,
      gathering: effectiveTime(n.gathering_time, league.gathering_time),
      rounds_per_night: n.rounds_per_night,
      planned_rounds: n.rounds_per_night ?? league.rounds_per_night,
      location: locationOf(n),
      place: effectiveLocation(n, league),
      second_location: secondLocationOf(n),
      // an earlier night with a Kolo is over by its date, tonight's once played out
      over: date < tonight ? rounds > 0 : date === tonight && overTonight,
      teams: date === tonight && teamsTonight > 0 ? teamsTonight : null,
      arrivals: arrivals.get(date) ?? 0,
      ...selectionOf(n),
    };
  });
}


// A new night with its own Početak, Okupljanje, Broj kola and place, or (left out or null) the league's, and a second
// place or none
export async function addLeagueNight(leagueId: number, night: LeagueNightAdd): Promise<void> {
  if ((await prisma.leagueNight.count({where: {league_id: leagueId}})) >= MAX_NIGHTS) {
    throw new InvalidResultError(MAX_NIGHTS_ERROR);
  }
  if (night.second_location_id != null) {
    const league = await prisma.league.findUnique({where: {league_id: leagueId}, select: {location_id: true}});
    if (!league) throw new NotFoundError("Liga ne postoji.");
    checkSecondPlace(night.location_id ?? null, league.location_id, night.second_location_id);
  }
  try {
    await prisma.leagueNight.create({
      data: {
        league_id: leagueId,
        night: nightValue(night.date),
        start_time: night.start_time ?? null,
        gathering_time: night.gathering_time ?? null,
        rounds_per_night: night.rounds_per_night ?? null,
        location_id: night.location_id ?? null,
        second_location_id: night.second_location_id ?? null,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") throw new InvalidResultError(NIGHT_TAKEN);
      if (error.code === "P2003" && String(error.meta?.field_name ?? "").includes("location")) locationRefused(error);
      if (error.code === "P2003") throw new NotFoundError("Liga ne postoji.");
    }
    throw error;
  }
}

// Removes a night that has no rounds (a draft counts too). withRounds (Obrisati odigranu večer?) removes a night that
// has some, with its rounds and what was played at them; standings and ratings are recalculated. A night teams have
// already said Tu smo for goes only withArrivals (the admin confirmed Maknuti večer?); their arrivals stay. Returns
// false when the league doesn't have that night.
export async function removeLeagueNight(leagueId: number, date: string, withRounds = false, withArrivals = false): Promise<boolean> {
  const night = nightValue(date);
  if (withRounds) {
    return prisma.$transaction(
      async (tx) => {
        if (!(await tx.leagueNight.count({where: {league_id: leagueId, night}}))) return false;
        await deleteNightTables(tx, leagueId, night);
        await tx.leagueNight.deleteMany({where: {league_id: leagueId, night}});
        return true;
      },
      {timeout: 60000}
    );
  }
  const rounds = await prisma.round.groupBy({by: ["status"], where: {round_date: night, leagueRounds: {some: {league_id: leagueId}}}});
  if (rounds.some((r) => r.status === "PUBLISHED")) {
    throw new InvalidResultError("Odigrane večeri ne mogu se ukloniti ovdje. Prvo obriši njihova kola na kartici Kola.");
  }
  if (rounds.length) throw new InvalidResultError("Ova večer ima skicu kola. Prvo je odbaci na kartici Skica.");
  if (!withArrivals && (await prisma.leagueArrival.count({where: {league_id: leagueId, night, left_at: null}})) > 0) {
    throw new InvalidResultError(NIGHT_HAS_ARRIVALS_ERROR);
  }
  const {count} = await prisma.leagueNight.deleteMany({where: {league_id: leagueId, night}});
  return count > 0;
}

// Moves a night to another date and sets its own Početak, Okupljanje, Broj kola and place and its second place (Uredi
// večer); any left out stays as it is, and null goes back to the league's (a null location_id: the league's place; a
// null second_location_id: one place; a null rounds_per_night: the league's Kola po večeri). Only a night still to be
// played: one that has passed or has rounds keeps its date, time and places. A moved night takes its Burza igrača ads
// and its Podjela along; a night that loses its second place loses its Podjela (a one-place night has none). Returns
// the night as Datumi shows it, or null when the league doesn't have that night.
export async function updateLeagueNight(leagueId: number, date: string, change: LeagueNightUpdate): Promise<LeagueNightRow | null> {
  const night = nightValue(date);
  const moveTo = change.date !== undefined && change.date !== date ? change.date : null;
  // "today" is the league night, as Datumi's form has it (datesToday): until 08:00 a night may move to tonight's
  if (moveTo != null && moveTo < leagueNightString()) throw new InvalidResultError(MOVE_TO_PAST_ERROR);
  return prisma.$transaction(async (tx) => {
    // creating a round holds the same lock, so no round lands on the night while it moves
    await lockLeague(tx, leagueId);
    const current = await tx.leagueNight.findUnique({
      where: {league_id_night: {league_id: leagueId, night}},
      select: {location_id: true, second_location_id: true, selected_only: true, league: {select: {location_id: true}}},
    });
    if (!current) return null;
    const rounds = await tx.round.count({where: {round_date: night, leagueRounds: {some: {league_id: leagueId}}}});
    // a night has passed once its league night is over (08:00 the next morning, DECISIONS 104), not at midnight
    if (rounds || date < leagueNightString()) throw new InvalidResultError(PAST_NIGHT_ERROR);
    if (moveTo != null && (await tx.leagueNight.count({where: {league_id: leagueId, night: nightValue(moveTo)}}))) {
      throw new InvalidResultError(NIGHT_TAKEN);
    }
    if (change.location_id !== undefined || change.second_location_id !== undefined) {
      const first = change.location_id === undefined ? current.location_id : change.location_id;
      const second = change.second_location_id === undefined ? current.second_location_id : change.second_location_id;
      checkSecondPlace(first, current.league.location_id, second);
    }
    // a night for selected teams is played at one place (Bela's DECISIONS 147)
    const second = change.second_location_id === undefined ? current.second_location_id : change.second_location_id;
    if (second != null && (change.selection?.selected_only ?? current.selected_only)) throw new InvalidResultError(ONE_PLACE_ERROR);
    // a one-place night has no Podjela
    if (change.second_location_id === null && current.second_location_id != null) {
      await tx.leagueNightTeam.deleteMany({where: {league_id: leagueId, night}});
    }
    const updated = await tx.leagueNight
      .update({
      where: {league_id_night: {league_id: leagueId, night}},
      data: {
        ...(moveTo == null ? {} : {night: nightValue(moveTo)}),
        start_time: change.start_time,
        ...(change.gathering_time === undefined ? {} : {gathering_time: change.gathering_time}),
        ...(change.rounds_per_night === undefined ? {} : {rounds_per_night: change.rounds_per_night}),
        ...(change.location_id === undefined ? {} : {location_id: change.location_id}),
        ...(change.second_location_id === undefined ? {} : {second_location_id: change.second_location_id}),
      },
      select: {
        start_time: true,
        gathering_time: true,
        rounds_per_night: true,
        ...NIGHT_PLACES,
        ...NIGHT_SELECTION,
        league: {select: {start_time: true, gathering_time: true, rounds_per_night: true, ...LOCATION}},
      },
    })
      .catch(locationRefused);
    const at = nightValue(moveTo ?? date);
    // Tko igra ovu večer: the night's way and list as saved
    const selection = change.selection
      ? await saveNightSelection(tx, leagueId, at, change.selection, second).then(() =>
          tx.leagueNight.findUniqueOrThrow({where: {league_id_night: {league_id: leagueId, night: at}}, select: NIGHT_SELECTION})
        )
      : updated;
    // a team looking for a substitute for that night looks for the new one
    if (moveTo != null) await tx.marketPost.updateMany({where: {league_id: leagueId, night}, data: {night: nightValue(moveTo)}});
    return {
      date: moveTo ?? date,
      played: false,
      rounds: 0,
      start_time: updated.start_time,
      time: effectiveTime(updated.start_time, updated.league.start_time),
      gathering_time: updated.gathering_time,
      gathering: effectiveTime(updated.gathering_time, updated.league.gathering_time),
      rounds_per_night: updated.rounds_per_night,
      planned_rounds: updated.rounds_per_night ?? updated.league.rounds_per_night,
      location: locationOf(updated),
      place: effectiveLocation(updated, updated.league),
      second_location: secondLocationOf(updated),
      // only a night not played yet changes here
      over: false,
      teams: null,
      arrivals: await tx.leagueArrival.count({where: {league_id: leagueId, night: at, left_at: null}}),
      ...selectionOf(selection),
    };
  });
}

// A round created on a date the league hadn't planned adds that night, so Raspored shows it as played
export async function ensureLeagueNight(tx: Prisma.TransactionClient, leagueId: number, night: Date): Promise<void> {
  await tx.leagueNight.createMany({data: [{league_id: leagueId, night}], skipDuplicates: true});
}
