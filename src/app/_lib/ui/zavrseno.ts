// Završeno natjecanje (canvas Piatnik Bela Liga: "NZ · Završeno natjecanje · početni ekran" T1–T2, L1–L4, and "MP1–MP2 ·
// Moje partije"; DECISIONS 176): what the start screen of a finished tournament or a played league night shows, and
// the Moje partije screen's groups. Framework free so it can be unit tested.
//
// - The navy card on top: the player's team when it played (its place of N, P-N-I, the difference, the rating change),
//   otherwise the winner with the 2nd and 3rd. A league night always shows that night, also once the league is over
//   (the user, 17.12.); only the rows under it change then (Ukupni poredak is final, Raspored has every night).
// - The rows: Poredak, Rezultati kola / Okupljanja, Moje partije (only for a team of the player's), Statistika (Uskoro
//   dolazi, off), Ekipe, the place or Raspored.
// - Moje partije: the team's tables, newest night first, each night under its date tile and "7. okupljanje" with the
//   team's place and P-N-I · difference; a tournament is one group.

import {isByeTeam} from "@/app/_lib/bye";
import {formatChange} from "@/app/_lib/ui/ratings";
import {TableRow, toTableRows} from "@/app/_lib/ui/tables";
import {count, NOUN} from "@/app/_lib/ui/text";

// A team's line of a ranked table (a night's, the season's, a tournament's), as the standings APIs give it
export type RankedLine = {
  team_id?: number;
  team: {team_name: string};
  rounds_played: number | string;
  wins?: number | string;
  draws?: number | string;
  losses?: number | string;
  point_difference: number | string;
  score?: number | string;
  photo_url?: string | null;
  players?: string[];
};

export type Record3 = {wins: number; draws: number; losses: number};

// "33-2-23": P-N-I as the canvas writes it
export const recordLabel = (r: Record3) => `${r.wins}-${r.draws}-${r.losses}`;

const n = (v: unknown) => Number(v ?? 0) || 0;
const played = (l: RankedLine) => n(l.rounds_played) > 0 && !isByeTeam(n(l.team_id));

// the player's team on top: its place of how many played, its record and difference
export type MineHero = {
  kind: "mine";
  place: number;
  of: number;
  teamId: number;
  team: string;
  photo: string | null;
  players: string[];
  record: Record3;
  diff: number;
  // the player's rating change over the day; null when it isn't rated (yet)
  rating: number | null;
};

// nobody of the player's played: the winner, and the 2nd and 3rd under it
export type WinnerHero = {
  kind: "winner";
  winner: {teamId: number; team: string; photo: string | null; players: string[]; record: Record3; diff: number; points: number};
  podium: {place: number; team: string; record: Record3; diff: number; points: number}[];
  of: number;
};

export type Hero = MineHero | WinnerHero;

const recordOf = (l: RankedLine): Record3 => ({wins: n(l.wins), draws: n(l.draws), losses: n(l.losses)});

// The navy card from a ranked table (a night's or a tournament's). myTeamId: the player's team in this competition;
// it is "mine" only when that team played. The place and "od N" are the table's own, as Dnevni poredak and Natjecanja
// count them (a team that came and played nothing is in it too); null while nothing is played.
export function heroOf(lines: RankedLine[], myTeamId: number | null, rating: number | null = null): Hero | null {
  const ranked = lines.filter((l) => !isByeTeam(n(l.team_id)));
  if (!ranked.some(played)) return null;
  const at = myTeamId == null ? -1 : ranked.findIndex((l) => n(l.team_id) === myTeamId && played(l));
  if (at >= 0) {
    const l = ranked[at];
    return {kind: "mine", place: at + 1, of: ranked.length, teamId: myTeamId as number, team: l.team.team_name, photo: l.photo_url ?? null, players: l.players ?? [], record: recordOf(l), diff: n(l.point_difference), rating};
  }
  const [w, ...rest] = ranked;
  return {
    kind: "winner",
    winner: {teamId: n(w.team_id), team: w.team.team_name, photo: w.photo_url ?? null, players: w.players ?? [], record: recordOf(w), diff: n(w.point_difference), points: n(w.score)},
    podium: rest.slice(0, 2).map((l, i) => ({place: i + 2, team: l.team.team_name, record: recordOf(l), diff: n(l.point_difference), points: n(l.score)})),
    of: ranked.length,
  };
}

// League points as the season table counts them: a win 2, a draw 1 (the user, 17.12.: "P*2 + N")
export const leaguePoints = (r: Record3) => r.wins * 2 + r.draws;

// The team's place in a ranked table (1-based); null when it isn't in it
export function placeIn(lines: RankedLine[], teamId: number | null): number | null {
  if (teamId == null) return null;
  const i = lines.filter((l) => !isByeTeam(n(l.team_id))).findIndex((l) => n(l.team_id) === teamId);
  return i < 0 ? null : i + 1;
}

// ---------- the rows ----------

export type OverviewIcon = "cup" | "list" | "grid" | "night" | "stats" | "cards" | "teams" | "place" | "calendar";

export type OverviewRow = {
  key: string;
  icon: OverviewIcon;
  title: string;
  sub: string;
  // null: the row is off (Statistika, Uskoro dolazi) or has nowhere to go
  href: string | null;
  // an external link (the place's map)
  external?: boolean;
  soon?: boolean;
};

const STATISTIKA: OverviewRow = {key: "statistika", icon: "stats", title: "Statistika", sub: "Uskoro dolazi", href: null, soon: true};

// "5 kola · 4 pobjede, 1 poraz" (Moje partije of a tournament)
function gamesSub(kolos: number, r: Record3): string {
  const parts = [count(r.wins, NOUN.pobjeda)];
  if (r.draws) parts.push(`${r.draws} neriješeno`);
  if (r.losses) parts.push(`${r.losses} ${r.losses === 1 ? "poraz" : "poraza"}`);
  return `${count(kolos, NOUN.kolo)} · ${parts.join(", ")}`;
}

// T1 / T2. mine: the player's team played it (its place and record); myGames: its tables played
export function tournamentRows(input: {
  id: number;
  teams: number;
  winner: string | null;
  myPlace: number | null;
  myRecord: Record3 | null;
  myKolos: number;
  place: {name: string; url: string | null} | null;
}): OverviewRow[] {
  const {id, teams, winner, myPlace, myRecord, myKolos, place} = input;
  const rows: OverviewRow[] = [
    {key: "poredak", icon: "list", title: "Poredak turnira", sub: myPlace != null && winner ? `Pobjednik ${winner} · vi ste ${myPlace}.` : count(teams, NOUN.ekipa), href: `/turniri/${id}/poredak`},
    {key: "kola", icon: "grid", title: "Rezultati kola", sub: "Svi stolovi, kolo po kolo", href: `/turniri/${id}/poredak?kolo=1`},
  ];
  if (myRecord && myKolos > 0) rows.push({key: "partije", icon: "cards", title: "Moje partije", sub: gamesSub(myKolos, myRecord), href: `/turniri/${id}/moje-partije`});
  rows.push(STATISTIKA);
  rows.push({key: "ekipe", icon: "teams", title: "Ekipe", sub: count(teams, NOUN.ekipa), href: `/turniri/${id}/ekipe`});
  if (place) rows.push({key: "mjesto", icon: "place", title: place.name, sub: place.url ? "Gdje se igralo · karta" : "Gdje se igralo", href: place.url, external: place.url != null});
  return rows;
}

// L1–L4. myTeamId: the player's team in the league (Moje partije stays while the league is theirs, also on a night the
// team didn't play; the user, 17.12.). leader: the season table's first after the night (the champion once it's over).
export function leagueRows(input: {
  leagueId: number;
  date: string;
  ended: boolean;
  teams: number;
  leader: string | null;
  myTeamId: number | null;
  myOverallPlace: number | null;
  myGames: {count: number; wins: number} | null;
  nightsPlayed: number;
  nightsTotal: number;
  nextNight: string | null;
  lastNight: string | null;
}): OverviewRow[] {
  const {leagueId, date, ended, teams, leader, myTeamId, myOverallPlace, myGames, nightsPlayed, nightsTotal, nextNight, lastNight} = input;
  const overallSub = ended
    ? myOverallPlace != null
      ? `Konačni poredak · vi ste ${myOverallPlace}.`
      : `Konačni poredak · ${count(teams, NOUN.ekipa)}`
    : myOverallPlace != null
      ? [`Vi ste ${myOverallPlace}.`, leader && myOverallPlace !== 1 ? `vodi ${leader}` : null].filter(Boolean).join(" · ")
      : [leader ? `Vodi ${leader}` : null, nightsTotal ? `${nightsPlayed} od ${nightsTotal} večeri` : null].filter(Boolean).join(" · ") || "Poredak sezone";
  const rows: OverviewRow[] = [
    {key: "ukupno", icon: "cup", title: "Ukupni poredak", sub: overallSub, href: `/league/${leagueId}/standings`},
    {key: "okupljanja", icon: "night", title: "Okupljanja", sub: `Poredak svake večeri · ${count(nightsPlayed, NOUN.večer)}`, href: `/league/${leagueId}/daily-standings?date=${date}`},
    STATISTIKA,
  ];
  if (myTeamId != null) {
    rows.push({
      key: "partije",
      icon: "cards",
      title: "Moje partije",
      // short enough for one line on the phone: "35 partija · 21 pobjeda"
      sub: myGames && myGames.count > 0 ? `${count(myGames.count, NOUN.partija)} · ${count(myGames.wins, NOUN.pobjeda)}` : "Sve vaše partije po okupljanjima",
      href: `/league/${leagueId}/moje-partije`,
    });
  }
  rows.push({key: "ekipe", icon: "teams", title: "Ekipe", sub: `${count(teams, NOUN.ekipa)} u ligi`, href: "/teams"});
  rows.push({
    key: "raspored",
    icon: "calendar",
    title: "Raspored",
    sub: ended || !nextNight ? [allNights(nightsTotal), lastNight ? `zadnja ${shortDate(lastNight)}` : null].filter(Boolean).join(" · ") : `Sljedeća večer ${shortDate(nextNight)}`,
    href: "/raspored",
  });
  return rows;
}

// "Svih 12 večeri", "Sve 3 večeri", "1 večer"
function allNights(total: number): string {
  if (total === 1) return "1 večer";
  const few = total % 10 >= 2 && total % 10 <= 4 && (total % 100 < 12 || total % 100 > 14);
  return `${few ? "Sve" : "Svih"} ${total} večeri`;
}

const WEEKDAY_SHORT = ["NED", "PON", "UTO", "SRI", "ČET", "PET", "SUB"];

// "ČET 17.12."
export function shortDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return `${WEEKDAY_SHORT[day]} ${Number(m[3])}.${Number(m[2])}.`;
}

// ---------- Moje partije ----------

export type GameOutcome = "pobjeda" | "poraz" | "nerijeseno";

// a closed table's outcome for the team: a draw is a table the two teams won alike (1 : 1, 2 : 2; never 0 : 0)
export function outcomeOf(t: Pick<TableRow, "teamAId" | "winsA" | "winsB">, teamId: number): GameOutcome {
  const [mine, theirs] = t.teamAId === teamId ? [t.winsA, t.winsB] : [t.winsB, t.winsA];
  return mine > theirs ? "pobjeda" : mine < theirs ? "poraz" : "nerijeseno";
}

export type GameTable = TableRow & {kolo: number; outcome: GameOutcome};

export type GamesGroup = {
  date: string;
  // "7. okupljanje" (a league night) or the tournament's name
  title: string;
  sub: string;
  // the team's place that night (null: not known)
  place: number | null;
  record: Record3;
  diff: number;
  tables: GameTable[];
};

// a table as Moje partije lists it: closed, the team at it, not the bye (a bye is no partija)
export function myGames(rows: (TableRow & {kolo: number})[], teamId: number): GameTable[] {
  return rows
    .filter((t) => t.done && !t.bye && (t.teamAId === teamId || t.teamBId === teamId))
    // every table is the team's: none is drawn as "my table" (the cream card), as MP1 draws them
    .map((t) => ({...t, mine: false, outcome: outcomeOf(t, teamId)}))
    .sort((a, b) => a.kolo - b.kolo);
}

// The team's record and difference over its tables
export function totalsOf(tables: GameTable[], teamId: number): Record3 & {diff: number} {
  let wins = 0,
    draws = 0,
    losses = 0,
    diff = 0;
  for (const t of tables) {
    if (t.outcome === "pobjeda") wins++;
    else if (t.outcome === "poraz") losses++;
    else draws++;
    const d = t.teamAId === teamId ? t.diffA : t.diffB;
    diff += d ?? 0;
  }
  return {wins, draws, losses, diff};
}

// A league's Moje partije: the team's tables by night, newest night first. nights: every night the league played, in
// order (its ordinal is "7. okupljanje"); places: the team's place on a night, by date.
export function leagueGroups(input: {
  tables: (TableRow & {kolo: number; date: string})[];
  teamId: number;
  nights: string[];
  places?: Record<string, number | null>;
  placeName?: (date: string) => string | null;
}): GamesGroup[] {
  const {tables, teamId, nights, places = {}, placeName = () => null} = input;
  const ordered = [...nights].sort();
  const dates = Array.from(new Set(tables.map((t) => t.date))).sort().reverse();
  return dates
    .map((date) => {
      const own = myGames(
        tables.filter((t) => t.date === date),
        teamId
      );
      const totals = totalsOf(own, teamId);
      const ordinal = ordered.indexOf(date) + 1;
      const kola = Math.max(0, ...own.map((t) => t.kolo));
      return {
        date,
        title: ordinal > 0 ? `${ordinal}. okupljanje` : "Okupljanje",
        sub: [placeName(date), kola ? count(kola, NOUN.kolo) : null].filter(Boolean).join(" · "),
        place: places[date] ?? null,
        record: totals,
        diff: totals.diff,
        tables: own,
      };
    })
    .filter((g) => g.tables.length > 0);
}

// "3-1-1 · +98" beside a group's header
export const groupLine = (g: Pick<GamesGroup, "record" | "diff">) => `${recordLabel(g.record)} · ${formatChange(g.diff)}`;

// ---------- a league night's facts (LeagueNightOverview) ----------

// What the night's screen says about the season around it, from the league's nights (Datumi): which gathering it was
// among the nights played (a night with a published Kolo), how many are played up to tonight, how many there are, the
// next one after tonight and the last one.
export function nightFacts(nights: {date: string; rounds: number}[], date: string, tonight: string) {
  const all = nights.map((n) => n.date).sort();
  const played = nights.filter((n) => n.rounds > 0).map((n) => n.date).sort();
  return {
    ordinal: played.indexOf(date) + 1,
    nightsPlayed: played.filter((d) => d <= tonight).length,
    nightsTotal: all.length,
    nextNight: all.find((d) => d > tonight) ?? null,
    lastNight: all[all.length - 1] ?? null,
  };
}

// The winner card's footer for a night the team didn't play: the league's champion once it is over, otherwise who led
// the season after that night
export function seasonLine(ended: boolean, leaderAfter: string | null, leaderNow: string | null): {label: string; team: string} | null {
  if (ended && leaderNow) return {label: "prvak lige", team: leaderNow};
  if (leaderAfter) return {label: "ukupno vodi", team: leaderAfter};
  return null;
}

// The tables of the viewer's team in a tournament, with their Kolo (Moje partije, MP2): published Kolos only
export function tournamentGames(r: {my_team_id: number | null; kolos: {number: number; published: boolean; tables: Parameters<typeof toTableRows>[0]}[]}): GameTable[] {
  if (r.my_team_id == null) return [];
  const rows = r.kolos.filter((k) => k.published).flatMap((k) => toTableRows(k.tables).map((t) => ({...t, kolo: k.number})));
  return myGames(rows, r.my_team_id);
}

// Vaš turnir's footer when the team didn't win it: the winner and its wins of the Kolos; null for the winner itself
export function tournamentWinnerLine(myPlace: number, standings: {team: {team_name: string}; wins?: number | string | null}[], rounds: number): {team: string; text: string} | null {
  const first = standings[0];
  if (myPlace === 1 || !first) return null;
  return {team: first.team.team_name, text: `${count(Number(first.wins ?? 0), NOUN.pobjeda)} od ${count(rounds, NOUN.kolo)}`};
}
