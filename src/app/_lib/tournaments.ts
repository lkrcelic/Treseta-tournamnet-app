// Tournaments (Turniri): how far one has got, its standings and the words the screens use for it. Framework free so it
// can be unit tested.
import {BYE_TEAM_ID, isByeTeam} from "@/app/_lib/bye";
import {DEFAULT_MATCH_END, MATCH_THRESHOLD, type MatchEnd} from "@/app/_lib/game/scoring";
import {leagueNightString} from "@/app/_lib/dates";
import {count, NOUN, plural} from "@/app/_lib/ui/text";

// upcoming: before Kolo 1 is published (sign-ups); active: from then until the last Kolo is played, or until 08:00 the
// morning after its day (DECISIONS 104); cancelled: Otkaži
export type TournamentPhase = "upcoming" | "active" | "finished" | "cancelled";

// One Kolo: its tables (the bye's included), how many are played and how many are being played; publishedAt: when it
// was published (its latest table's published_at; null for a draft or a row without it)
export type KoloSummary = {number: number; published: boolean; tables: number; done: number; live: number; publishedAt?: Date | string | null};

// The last day of a started tournament, which it is over at 08:00 after at the latest: its date, or the league night
// its latest Kolo was published on when that is later. Publishing a Kolo always reopens a tournament (DECISIONS 77),
// also after its day, and 08:00 after that night stays the last check (DECISIONS 104). Dates are YYYY-MM-DD.
export function tournamentLastDay(date: string, lastPublishedAt: Date | string | null | undefined): string {
  const published = lastPublishedAt ? leagueNightString(new Date(lastPublishedAt)) : null;
  return published != null && published > date ? published : date;
}

// A tournament's table as the Kolo summaries read it (service/tournament/load.ts LoadedTable)
export type KoloTableFacts = {kolo: number; status: "DRAFT" | "APPROVED" | "PUBLISHED"; open: boolean; active: boolean; played: number; ongoing: unknown; published_at: Date | null};

// A table counts as being played once a match is running at it or was played
export const tableStarted = (t: Pick<KoloTableFacts, "active" | "played" | "ongoing" | "open">) => !t.open || t.active || t.played > 0 || t.ongoing != null;

// Every Kolo with its tables: a Kolo's tables share its status (a draft until it is published), and its publish time is
// its latest table's (a Kolo published after the tournament's day reopens it: DECISIONS 77, 104)
export function koloSummaries(tables: KoloTableFacts[]): KoloSummary[] {
  const byKolo = new Map<number, KoloTableFacts[]>();
  for (const t of tables) byKolo.set(t.kolo, [...(byKolo.get(t.kolo) ?? []), t]);
  return Array.from(byKolo, ([number, list]) => ({
    number,
    published: list.every((t) => t.status === "PUBLISHED"),
    tables: list.length,
    done: list.filter((t) => !t.open).length,
    live: list.filter((t) => t.open && tableStarted(t)).length,
    publishedAt: list.reduce<Date | null>((latest, t) => (t.published_at && (!latest || t.published_at > latest) ? t.published_at : latest), null),
  })).sort((a, b) => a.number - b.number);
}

// When the latest published Kolo was published (a draft doesn't count), null before any
export function lastPublishedAt(kolos: KoloSummary[]): Date | null {
  let latest: Date | null = null;
  for (const k of kolos) {
    if (!k.published || k.publishedAt == null) continue;
    const at = new Date(k.publishedAt);
    if (!latest || at > latest) latest = at;
  }
  return latest;
}

// A started tournament is finished once its last Kolo is played: the last published Kolo at or past its rounds (a 7th
// Kolo of six counts) and every table closed. At the latest it is finished at 08:00 the morning after its last day
// (tournamentLastDay: its date, or the night its latest Kolo was published on), with the Kolos played so far; a table
// still open then stays unplayed. Nothing is stored: until that 08:00 a match reopened makes it active again, and a
// Kolo published, even later, always does (it moves the last day). date: YYYY-MM-DD.
export function tournamentPhase(
  t: {startedAt: Date | string | null; cancelledAt: Date | string | null; rounds: number; date: string},
  kolos: KoloSummary[],
  now: Date = new Date(),
): TournamentPhase {
  if (t.cancelledAt) return "cancelled";
  if (!t.startedAt) return "upcoming";
  if (leagueNightString(now) > tournamentLastDay(t.date, lastPublishedAt(kolos))) return "finished";
  const published = kolos.filter((k) => k.published);
  const last = Math.max(0, ...published.map((k) => k.number));
  return last >= t.rounds && published.every(kolosDone) ? "finished" : "active";
}

const kolosDone = (k: KoloSummary) => k.tables > 0 && k.done === k.tables;

// Still coming up for the players (Sljedeći turnir, Nadolazeći turniri): not started and not before today. One whose day
// passed without Kolo 1 published stays "upcoming" for the admin (who can still start, move or cancel it) but isn't
// shown to the players as coming up. today: the league's date (YYYY-MM-DD).
export function isComingUp(t: {phase: TournamentPhase; date: string}, today: string): boolean {
  return t.phase === "upcoming" && t.date >= today;
}

// The tournament the card on top of Početna · Turniri (and the computer's strip) shows, as in Treseta: one being played
// that the viewer plays in; else the soonest coming up (the viewer's first on the same day; isComingUp leaves out one
// whose day passed without starting). Someone not playing follows a tournament being played from the Uživo row.
// today: the league's date (YYYY-MM-DD).
export function mainTournament<T extends {phase: TournamentPhase; date: string; me: {status: "REGISTERED" | "WAITING"} | null}>(list: T[], today: string): T | null {
  return list.find((t) => t.phase === "active" && t.me?.status === "REGISTERED") ?? upcomingTournaments(list, today)[0] ?? null;
}

// The card on top of the Turniri tab on the phone (the user, 8.12., DECISIONS 139): a tournament being played only for a
// team that still plays in it, waiting for its next Kolo. A team that is excluded, didn't confirm or left (not active),
// or has played its last Kolo (the last Kolo is out and its table isn't open any more) gets what someone not playing
// gets: the next tournament coming up, or none. It follows the one being played from the Uživo row. kolo_count: every
// Kolo, a playoff's rounds too (a team in the playoff waits for its next round after the Swiss Kolos).
export function waitsForKolo(t: {phase: TournamentPhase; kolo_count: number; live_kolo: number | null; completed_kolos: number; me: {status: "REGISTERED" | "WAITING"; active: boolean; excluded: unknown} | null}): boolean {
  const me = t.me;
  if (t.phase !== "active" || me?.status !== "REGISTERED" || me.excluded || !me.active) return false;
  return (t.live_kolo ?? t.completed_kolos) < t.kolo_count;
}

export function turniriTopTournament<T extends Parameters<typeof waitsForKolo>[0] & {date: string}>(list: T[], today: string): T | null {
  return mainTournament(list.filter((t) => t.phase !== "active" || waitsForKolo(t)), today);
}

type Listed = {phase: TournamentPhase; date: string; me: {status: "REGISTERED" | "WAITING"} | null};

// Uživo (Početna's row and /turniri/uzivo): every tournament being played, for anyone, not only its players. The
// viewer's own first (playing, then waiting), then the latest day first.
export function liveTournaments<T extends Listed>(list: T[]): T[] {
  const mine = (t: T) => (t.me?.status === "REGISTERED" ? 0 : t.me ? 1 : 2);
  return list.filter((t) => t.phase === "active").sort((a, b) => mine(a) - mine(b) || b.date.localeCompare(a.date));
}

// Nadolazeći turniri (Početna's row and /turniri/nadolazeci): every one still coming up (isComingUp), the soonest first,
// the viewer's first on the same day
export function upcomingTournaments<T extends Listed>(list: T[], today: string): T[] {
  return list.filter((t) => isComingUp(t, today)).sort((a, b) => a.date.localeCompare(b.date) || Number(!!b.me) - Number(!!a.me));
}

// How far a tournament being played has got: "Kolo 3 od 7" while a Kolo is played, "Nakon 2 od 7 kola" between Kolos;
// of every Kolo, a playoff's rounds too (kolo_count)
export function liveProgressLabel(t: {live_kolo: number | null; completed_kolos: number; kolo_count: number}): string {
  return t.live_kolo ? `Kolo ${t.live_kolo} od ${t.kolo_count}` : `Nakon ${t.completed_kolos} od ${count(t.kolo_count, NOUN.kolo)}`;
}

const MONTHS = ["Siječanj", "Veljača", "Ožujak", "Travanj", "Svibanj", "Lipanj", "Srpanj", "Kolovoz", "Rujan", "Listopad", "Studeni", "Prosinac"];

// The group heading on /turniri/uzivo: "Danas", "Jučer", else the date ("08.11.2026"). today: YYYY-MM-DD in league time.
export function liveDayLabel(date: string, today: string): string {
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000);
  if (days === 0) return "Danas";
  if (days === 1) return "Jučer";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : date;
}

// The group heading on /turniri/nadolazeci: the month ("Studeni"), with the year when it isn't this year
// ("Siječanj 2027"). today: YYYY-MM-DD in league time.
export function monthLabel(date: string, today: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(date);
  if (!m) return date;
  const month = MONTHS[Number(m[2]) - 1] ?? date;
  return m[1] === today.slice(0, 4) ? month : `${month} ${m[1]}`;
}

// The Kolos played to the end ("Nakon 2 od 9 kola")
export function completedKolos(kolos: KoloSummary[]): number {
  return kolos.filter((k) => k.published && kolosDone(k)).length;
}

// The Kolo being played: the last one published while it isn't over; null before Kolo 1 and between Kolos
export function liveKolo(kolos: KoloSummary[]): number | null {
  const published = kolos.filter((k) => k.published).sort((a, b) => b.number - a.number);
  return published.length > 0 && !kolosDone(published[0]) ? published[0].number : null;
}

// The Kolo on the screen at the club (Kolo preko cijelog ekrana): the last one published — the one being played, and
// between Kolos the one just played until the next is out, as Dnevni poredak follows the league's round being played.
// A draft isn't shown; null before Kolo 1 is out.
export function screenKolo(kolos: {number: number; published: boolean}[]): number | null {
  const published = kolos.filter((k) => k.published).map((k) => k.number);
  return published.length > 0 ? Math.max(...published) : null;
}

// Kolo preko cijelog ekrana's arrows: the Kolo out before (-1) or after (+1) the one on the screen; null at the first
// and at the last one out, which has no arrow that way. A draft isn't out, so the arrows never reach it.
export function screenKoloStep(kolos: {number: number; published: boolean}[], current: number, dir: -1 | 1): number | null {
  const out = kolos.filter((k) => k.published).map((k) => k.number).sort((a, b) => a - b);
  const i = out.indexOf(current);
  return i < 0 ? null : (out[i + dir] ?? null);
}

// Objava novog kola: the Kolo the Kola tab moves to when the last Kolo out (screenKolo) went from `before` to `after`
// between two reads of the tournament — a Kolo just published, on this screen, from the phone or by Automatska kola.
// Only a Kolo the admin picked (a click, or ?kolo= in the address) moves: a tab with nothing picked follows by itself
// (defaultKolo: the draft first, else the Kolo being played), so it is on the new Kolo already and keeps going to the
// next draft. Nothing moves on the first read (before is null: the address's Kolo stands), for a draft (it isn't
// out) or when a Kolo is deleted. Null: the tab stays.
export function koloOnPublish(picked: number | null, before: number | null, after: number | null): number | null {
  return picked != null && before != null && after != null && after > before ? after : null;
}

// The tournament's last Kolo is made (a draft or published): there is no next Kolo to join, so Tu smo · Želimo
// uskočiti isn't offered any more
export function lastKoloMade(kolos: KoloSummary[], rounds: number): boolean {
  return kolos.some((k) => k.number >= rounds);
}

/**
 * Whether a team can sign up at this very moment (Otvorene prijave, DECISIONS #88).
 *
 * A closed tournament takes teams only before it starts — the start time shuts the sign-ups for good. An open one
 * takes them all through the tournament, until its last Kolo is made (a draft counts): after that there is no next
 * Kolo to come into, the same line the Tu smo · Želimo uskočiti button stops at. The admin's own Prijave switch wins
 * over both, and a cancelled or finished tournament takes nobody.
 */
export function signUpsOpenNow(t: {phase: TournamentPhase; registrationsOpen: boolean; openSignups: boolean; lastKoloMade: boolean}): boolean {
  if (!t.registrationsOpen) return false;
  if (t.phase === "upcoming") return true;
  return t.phase === "active" && t.openSignups && !t.lastKoloMade;
}

/**
 * Sakrij broj prijava (DECISIONS #93): whether this viewer is kept from the number of teams signed up and the list of
 * them. Only before Kolo 1 (from then on the standings list every team anyway), and never for whoever runs the
 * tournament.
 */
export function entriesHidden(t: {hideEntries: boolean; phase: TournamentPhase; manager: boolean}): boolean {
  return t.hideEntries && !t.manager && t.phase === "upcoming";
}

/**
 * Whether a team coming in now counts as present, so its entry is written with Tu smo and active and the next Kolo's
 * draft pairs it (DECISIONS #88, your words: "ako su se prijavili podrazumijeva se da su tamo").
 *
 * That starts at the **start time**, not at Kolo 1: between the two the day's switch has already decided who is here,
 * so a team that signs up then is just as much here as one that signs up while a Kolo is played. Only a tournament
 * with Otvorene prijave does this — a closed one keeps the old flow, where a team added late is marked by the admin.
 */
export function joinsAsPresent(t: {openSignups: boolean; dayClosed: boolean}): boolean {
  return t.openSignups && t.dayClosed;
}

/**
 * Switching Otvorene prijave off while the tournament is played closes the sign-ups with it. The database refuses a
 * started tournament that keeps them open (Tournament_started_check), so without this the save would be a 500.
 */
export function signUpsCloseWithSwitch(t: {started: boolean; registrationsOpen: boolean; openSignupsAfter: boolean}): boolean {
  return t.started && t.registrationsOpen && !t.openSignupsAfter;
}

// The most Kolos a tournament has (Tournament_rounds_check)
export const KOLO_MAX = 20;

// Dodaj kolo out of order: "Turnir ima 1 kolo: novo je Kolo 2." (#34)
export function nextKoloOnlyError(rounds: number): string {
  return `Turnir ima ${count(rounds, NOUN.kolo)}: novo je Kolo ${rounds + 1}.`;
}

// Broj kola lowered below the published Kolos: "Objavljeno je već 1 kolo", "Objavljena su već 2 kola" (#34)
export function publishedKolaError(published: number): string {
  const verb = plural(published, "Objavljeno je", "Objavljena su", "Objavljeno je");
  return `${verb} već ${count(published, NOUN.kolo)}: broj kola ne može biti manji.`;
}

// Prijave's count of teams: "3 ekipe", or against the cap "22 / 24 ekipa · pun" (#34)
export function registeredTeamsLabel(teams: number, maxTeams: number | null): string {
  if (maxTeams == null) return count(teams, NOUN.ekipa);
  return `${teams} / ${maxTeams} ekipa${teams >= maxTeams ? " · pun" : ""}`;
}

/**
 * Obriši kolo on the admin's Kola: **any** Kolo can go, whatever its state (DECISIONS #87) — still to come, a draft,
 * out, being played or played. The tournament always has one Kolo less afterwards, and the Kolos after the deleted
 * one move up a number.
 *
 * What is actually deleted is the deleted Kolo's tables **and those of every made Kolo after it**, because those were
 * paired by its results. So deleting a Kolo nobody has made yet deletes nothing at all: it is only a line in the plan.
 * Deleting Kolo 1 of a tournament being played clears what was played and leaves the plan one Kolo shorter, ready to
 * be made again.
 *
 * One Kolo always stays, so a tournament of one Kolo can't lose it. `step` is what this Kolo is; `alsoGo` are the made
 * Kolos after it that go too; `rounds` is what the tournament is left with; `resultsGo` means someone has sat down at
 * one of the tables that go, so results and ratings change; `ends` means the Kolos that stay are all played, so
 * deleting this one ends the tournament. null: this Kolo can't go.
 */
export type KoloRemoval = {
  number: number;
  step: "waiting" | "draft" | "out" | "live" | "played";
  alsoGo: number[];
  rounds: number;
  ends: boolean;
  resultsGo: boolean;
  // Švicarac + playoff: the tournament keeps its Kolos (Broj kola is fixed), the Kolo is made again (DECISIONS 168)
  keeps?: boolean;
};

export type KoloState = {number: number; published: boolean; played: boolean; done: boolean};

export function koloRemovalOf(rounds: number, n: number, kolos: KoloState[]): KoloRemoval | null {
  if (n < 1 || n > rounds) return null;
  // a tournament has to keep a Kolo
  const left = rounds - 1;
  if (left < 1) return null;
  const byNumber = new Map(kolos.map((k) => [k.number, k]));
  const mine = byNumber.get(n);
  // this Kolo and every made Kolo after it: their tables go together
  const made = kolos.filter((k) => k.number >= n).map((k) => k.number).sort((a, b) => a - b);
  const step = !mine ? "waiting" : !mine.published ? "draft" : !mine.played ? "out" : mine.done ? "played" : "live";
  // what stays is Kolo 1..n-1, so the tournament is over only when the deleted one was the last and the rest are played
  const ends = left === n - 1 && Array.from({length: n - 1}, (_, i) => byNumber.get(i + 1)).every((k) => k != null && k.published && k.done);
  const resultsGo = kolos.some((k) => k.number >= n && k.played);
  return {number: n, step, alsoGo: made.filter((x) => x !== n), rounds: left, ends, resultsGo};
}

// Obriši kolo of Švicarac + playoff: only the last Kolo made, and the tournament keeps its Kolos, Broj kola (rounds)
// with them (DECISIONS 168)
export function stagedKoloRemovalOf(rounds: number, n: number, kolos: KoloState[]): KoloRemoval | null {
  const last = Math.max(0, ...kolos.map((k) => k.number));
  const mine = kolos.find((k) => k.number === n);
  if (!mine || n !== last) return null;
  const step = !mine.published ? "draft" : !mine.played ? "out" : mine.done ? "played" : "live";
  return {number: n, step, alsoGo: [], rounds, ends: false, resultsGo: mine.played, keeps: true};
}

// Deleting this Kolo deletes results too: its own, or those of the made Kolos that go with it. The confirmation then
// reads "Obriši s rezultatima" and the request carries ?rezultati=1.
export const removesResults = (r: KoloRemoval) => r.resultsGo;

// Anything but a Kolo nobody has made yet: the confirmation says what the deletion costs and carries the warning sign
export const koloRemovalWarns = (r: KoloRemoval) => r.step !== "waiting" || r.alsoGo.length > 0;

/**
 * Someone has sat down at this table: it is closed, a match was played at it, or one is being played. Word for word
 * the question the server asks before it deletes a Kolo (deleteKolo), so the confirmation and the refusal can never
 * disagree — a table whose match an admin finished without a winner is open with no wins on it, and reading only the
 * wins left the dialog saying plain "Obriši kolo" while the server refused and asked for the results to be confirmed,
 * which that dialog could not then offer. The bye's table is nobody's play.
 */
export function tableWasPlayed(t: {team1Id: number; team2Id: number; open: boolean; matches: number; ongoing: number}): boolean {
  if (isByeTeam(t.team1Id) || isByeTeam(t.team2Id)) return false;
  return !t.open || t.matches > 0 || t.ongoing > 0;
}

// Each of the tournament's Kolos as the admin's list shows it (Kola): played, being played, a draft waiting to be
// published, or still to come
export type KoloStep = "played" | "live" | "draft" | "waiting";

export function koloSteps(rounds: number, kolos: KoloSummary[]): {number: number; step: KoloStep}[] {
  const byNumber = new Map(kolos.map((k) => [k.number, k]));
  const last = Math.max(rounds, ...kolos.map((k) => k.number));
  return Array.from({length: last}, (_, i) => {
    const k = byNumber.get(i + 1);
    const step: KoloStep = !k ? "waiting" : !k.published ? "draft" : kolosDone(k) ? "played" : "live";
    return {number: i + 1, step};
  });
}

// How long a Kolo lasts (the admin's timer): it starts when it is published (the players go to their tables then, and
// the Nedolazak question counts from then too) and ends when its last table is closed. A table's close is the latest
// end of its matches or of its no-show or skip; the bye's matches have no end, so they don't count. ended is null while
// a table is open. A finished Kolo whose tables don't say when they closed (rounds from before) has no times at all,
// so no timer runs on: it just shows as Odigrano.
export function koloTimes(tables: {published_at: Date | null; open: boolean; closed_at: Date | null}[]): {started_at: Date | null; ended_at: Date | null} {
  const none = {started_at: null, ended_at: null};
  const starts = tables.map((t) => t.published_at?.getTime()).filter((ms): ms is number => ms != null);
  if (starts.length === 0) return none;
  const started = Math.min(...starts);
  if (tables.some((t) => t.open)) return {started_at: new Date(started), ended_at: null};
  const ends = tables.map((t) => t.closed_at?.getTime()).filter((ms): ms is number => ms != null && ms >= started);
  return ends.length ? {started_at: new Date(started), ended_at: new Date(Math.max(...ends))} : none;
}

// A Kolo's draft seats other teams than the ones that play now: one joined, left, or was excluded or let back after it
// was made (Kolo 1 before the start, any later Kolo made by itself when the Kolo before it ended). It has to be made
// again before it is published. The bye is not a team.
export function draftIsStale(draft: {team1Id: number; team2Id: number}[], playing: number[]): boolean {
  if (draft.length === 0) return false;
  const seated = new Set(draft.flatMap((t) => [t.team1Id, t.team2Id]).filter((id) => !isByeTeam(id)));
  return seated.size !== new Set(playing).size || playing.some((id) => !seated.has(id));
}

// The draft's smokers for Skica kola's Pušački stolovi card: each team's smokers as its table was seated, added up, and
// the teams with at least one. A team is counted once, the bye never.
export function draftSmokers(tables: {team1_id: number; team2_id: number; team1_smokers: number; team2_smokers: number}[]): {smokers: number; teams: number} {
  const byTeam = new Map<number, number>();
  for (const t of tables) {
    if (!isByeTeam(t.team1_id)) byTeam.set(t.team1_id, t.team1_smokers);
    if (!isByeTeam(t.team2_id)) byTeam.set(t.team2_id, t.team2_smokers);
  }
  const counts = Array.from(byTeam.values()).filter((n) => n > 0);
  return {smokers: counts.reduce((sum, n) => sum + n, 0), teams: counts.length};
}

// ---------- standings ----------

// A published table as the standings read it
export type TableResult = {
  kolo: number;
  team1Id: number;
  team2Id: number;
  team1Wins: number;
  team2Wins: number;
  open: boolean;
  // play has started at it (a match is running or was played)
  started: boolean;
  // team1's points minus team2's, over the matches played
  diff: number;
  // false for a skipped table (Nedolazak za stol: nobody started or answered in 10 minutes): it isn't counted
  scored: boolean;
  // the matches the table plays (Partija po kolu, 2 or 1): a match is worth a point, so a table won is worth that many
  matches: number;
};

export type TeamTotals = {
  teamId: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  // a win 2 (1 with one match a table), a draw 1
  points: number;
  difference: number;
  // a table of the team is being played
  live: boolean;
};

// Every team's totals from the tables played to the end, as in the league: a table won (more matches won) is a win,
// worth a point a match (2, or 1 with one match a table), equal matches a draw (1); the difference is of the points of
// every match played, the bye's 5:0 matches and a no-show's too (it is scored as a bye). A skipped table counts for nobody. Teams
// without a table yet have zeros.
export function tournamentTotals(teamIds: number[], tables: TableResult[]): Map<number, TeamTotals> {
  const totals = new Map<number, TeamTotals>(
    teamIds.map((id) => [id, {teamId: id, played: 0, wins: 0, draws: 0, losses: 0, points: 0, difference: 0, live: false}])
  );
  const side = (id: number) => {
    if (isByeTeam(id)) return null;
    let t = totals.get(id);
    if (!t) {
      // a team that left the tournament after it played keeps its results
      t = {teamId: id, played: 0, wins: 0, draws: 0, losses: 0, points: 0, difference: 0, live: false};
      totals.set(id, t);
    }
    return t;
  };
  for (const table of tables) {
    const sides: [TeamTotals | null, number, number, number][] = [
      [side(table.team1Id), table.team1Wins, table.team2Wins, table.diff],
      [side(table.team2Id), table.team2Wins, table.team1Wins, -table.diff],
    ];
    for (const [t, won, lost, diff] of sides) {
      if (!t) continue;
      if (table.open) {
        if (table.started) t.live = true;
        continue;
      }
      if (!table.scored) continue;
      t.played += 1;
      if (won > lost) {
        t.wins += 1;
        t.points += table.matches;
      } else if (won === lost) {
        t.draws += 1;
        t.points += 1;
      } else t.losses += 1;
      t.difference += diff;
    }
  }
  return totals;
}

// The standings order: points, then the difference, then the head-to-head ("međusobni omjer"): among the teams level
// on both, the points and then the difference of only the tables they played against each other; then the name. Without
// tables only points, difference and name count.
export function rankTeams<T extends {name: string; totals: TeamTotals}>(teams: T[], tables: TableResult[] = []): T[] {
  const sorted = [...teams].sort(
    (a, b) => b.totals.points - a.totals.points || b.totals.difference - a.totals.difference || a.name.localeCompare(b.name, "hr")
  );
  const out: T[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i + 1;
    while (j < sorted.length && sorted[j].totals.points === sorted[i].totals.points && sorted[j].totals.difference === sorted[i].totals.difference) j++;
    const group = sorted.slice(i, j);
    if (group.length > 1 && tables.length > 0) {
      const ids = new Set(group.map((t) => t.totals.teamId));
      const mutual = tournamentTotals(Array.from(ids), tables.filter((t) => ids.has(t.team1Id) && ids.has(t.team2Id)));
      const h2h = (t: T) => mutual.get(t.totals.teamId)!;
      group.sort((a, b) => h2h(b).points - h2h(a).points || h2h(b).difference - h2h(a).difference || a.name.localeCompare(b.name, "hr"));
    }
    out.push(...group);
    i = j;
  }
  return out;
}

// Every team's opponents so far, for the next Kolo's pairing (the bye counts as an opponent, BYE_TEAM_ID)
export function opponentsOf(tables: TableResult[]): Map<number, number[]> {
  const out = new Map<number, number[]>();
  const add = (team: number, opponent: number) => {
    if (isByeTeam(team)) return;
    out.set(team, [...(out.get(team) ?? []), isByeTeam(opponent) ? BYE_TEAM_ID : opponent]);
  };
  for (const t of tables) {
    add(t.team1Id, t.team2Id);
    add(t.team2Id, t.team1Id);
  }
  return out;
}

// ---------- words ----------

// "Danas", "Sutra", "Za 6 dana" before the day; "" after it (today: YYYY-MM-DD in league time)
export function daysUntilLabel(date: string, today: string): string {
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (Number.isNaN(days) || days < 0) return "";
  if (days === 0) return "Danas";
  if (days === 1) return "Sutra";
  return `Za ${days} ${plural(days, "dan", "dana", "dana")}`;
}

// Pravila igre's line: Trešeta's own match, to 41 or 51 (a tournament's Igra se do), with zvanja or without, and how it
// ends, "s ovim dosta" or "na prolaz" (in that order)
export function rulesLabel(declarations: boolean, threshold: number = MATCH_THRESHOLD, end: MatchEnd = DEFAULT_MATCH_END): string {
  return `${threshold} · ${declarations ? "zvanja" : "bez zvanja"} · ${matchEndLabel(end)}`;
}

export const matchEndLabel = (end: MatchEnd): string => (end === "NA_PROLAZ" ? "na prolaz" : "s ovim dosta");

// A tournament's chips after its format on a card ("5 kola · bez zvanja · do 51 · na prolaz"): what differs from a
// league night's match (zvanja, to 41, "s ovim dosta"), so the usual tournament says nothing more. Treseta's Igra se do
// and Kraj partije (BELA_SYNC.md · Game rules); Bela's cards have only "bez zvanja"
export function rulesChips(t: {declarations: boolean; score_threshold: number; match_end: MatchEnd}): string {
  return `${t.declarations ? "" : " · bez zvanja"}${t.score_threshold > MATCH_THRESHOLD ? ` · do ${t.score_threshold}` : ""}${t.match_end === "NA_PROLAZ" ? " · na prolaz" : ""}`;
}

// The tournament form's grey note under Kraj partije
export function matchEndNote(end: MatchEnd): string {
  return end === "NA_PROLAZ"
    ? "Pobjeđuje ekipa s više bodova kad netko dođe do cilja. Kod izjednačenja igra se još jedna igra (+5 min). Umjesto ručnog unosa igrači imaju Kaput (11 : 0)."
    : "Ekipa može zvati „s ovim dosta” i pobijediti i s manje bodova. Kod izjednačenja cilj se diže za 10 (+5 min).";
}

// How long a match takes, from the club's games: to 41 without zvanja 95 % of the matches end within 40 minutes, with
// zvanja (they reach the target sooner) within 35, and to 51 everything takes 5 minutes more
export function typicalGameMinutes(threshold: number, declarations: boolean): number {
  return (declarations ? 35 : 40) + (threshold > MATCH_THRESHOLD ? 5 : 0);
}

// The tournament form's grey note under Zvanja and Igra se do, for choosing Vrijeme partije
export function gameLengthNote(threshold: number, declarations: boolean): string {
  const format = `do ${threshold}, ${declarations ? "sa zvanjima" : "bez zvanja"}`;
  return (
    `Za ovaj format (${format}) 95 % partija završi unutar ${typicalGameMinutes(threshold, declarations)} min. ` +
    "Do 41 bez zvanja to je 40 min, sa zvanjima 35 min; do 51 sve traje 5 min dulje (45 min bez zvanja, 40 min sa zvanjima)."
  );
}

// How the standings are ordered, as Poredak tells the admin: a win is worth 1 with one match a table (no draws then)
export function standingsOrderLabel(matchesPerRound: number): string {
  const points = matchesPerRound === 1 ? "pobjeda 1" : "pobjeda 2, neriješeno 1";
  return `Redoslijed: bodovi (${points}), pa razlika bodova, pa međusobni omjer na turniru.`;
}

// The format line: "9 kola" (two matches a table, as in a league) or "9 kola · 1 partija po kolu"
export function formatLabel(rounds: number, matchesPerRound: number): string {
  const kola = count(rounds, NOUN.kolo);
  return matchesPerRound === 1 ? `${kola} · 1 partija po kolu` : kola;
}

// The format's row on the tournament's page (DECISIONS 159): a Švicarac as before; Švicarac + playoff "9 kola švicarca +
// playoff 16", and how the Swiss leads to the playoff
export function formatRow(t: {rounds: number; matches_per_round: number; format: string; playoff_size: number | null; repechage: boolean}): {title: string; sub: string} {
  if (t.format !== "SWISS_PLAYOFF" || !t.playoff_size) return {title: formatLabel(t.rounds, t.matches_per_round), sub: "Igra se u parovima · jedan poredak"};
  const swiss = `${count(t.rounds, NOUN.kolo)} švicarca + playoff ${t.playoff_size}`;
  return {
    title: t.matches_per_round === 1 ? `${swiss} · 1 partija po kolu` : swiss,
    sub: t.repechage ? "Od 2. kola ispadaju zadnji · repasaž za ispale" : `Nakon švicarca prvih ${t.playoff_size} ide u playoff`,
  };
}

// The repasaž's row (DECISIONS 159): its price, bought from the organizer on the day; none without a repasaž
export function repechageRow(t: {format: string; repechage: boolean; repechage_fee: number}): {title: string; sub: string} | null {
  if (t.format !== "SWISS_PLAYOFF" || !t.repechage) return null;
  return t.repechage_fee > 0
    ? {title: `Repasaž ${t.repechage_fee} € po ekipi`, sub: "Kupuje se na turniru, kod organizatora"}
    : {title: "Repasaž bez plaćanja", sub: "Ekipa koja ispadne nastavlja u Repasažu"};
}

// The entry fee's row: "Kotizacija 40 € po ekipi" (paid on the day; per team since 14.12.2026, DECISIONS 156), or no
// fee: "Bez stresa, bez obveza"
export function feeLabel(entryFee: number): {title: string; sub: string; free: boolean} {
  return entryFee > 0
    ? {title: `Kotizacija ${entryFee} € po ekipi`, sub: "Plaća se na dan turnira", free: false}
    : {title: "Bez stresa, bez obveza", sub: "Nema kotizacije", free: true};
}

export type Prize = {place: number; prize: string; description: string};

const MONEY = /^\s*(\d+(?:[.,]\d+)?)\s*€\s*$/;

// "prvo mjesto", "prva dva mjesta", "prva tri mjesta", "prvih 5 mjesta"
function placesLabel(n: number): string {
  if (n === 1) return "prvo mjesto";
  if (n === 2) return "prva dva mjesta";
  if (n === 3) return "prva tri mjesta";
  if (n === 4) return "prva četiri mjesta";
  return `prvih ${n} mjesta`;
}

// The form's one field per place (DECISIONS 164) and the two columns it is stored in: the first line is the prize
// (VarChar 100), the other lines the description (VarChar 200). Empty lines go; a saved place reads back as one text.
export const PRIZE_FIRST_LINE_MAX = 100;
export const PRIZE_REST_MAX = 200;

export function prizeText(p: Pick<Prize, "prize" | "description">): string {
  return [p.prize, p.description].map((t) => t.trim()).filter(Boolean).join("\n");
}

export function prizeOfText(text: string): {prize: string; description: string} {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return {prize: lines[0] ?? "", description: lines.slice(1).join("\n")};
}

// What is wrong with one place's field, in the form's words; null when it fits the columns
export function prizeTextError(text: string, place: number): string | null {
  const p = prizeOfText(text);
  if (p.prize.length > PRIZE_FIRST_LINE_MAX) return `${place}. mjesto: prvi red može imati najviše ${PRIZE_FIRST_LINE_MAX} znakova.`;
  if (p.description.length > PRIZE_REST_MAX) return `${place}. mjesto: nagrade ispod prvog reda mogu imati najviše ${PRIZE_REST_MAX} znakova.`;
  return null;
}

// One place's prizes, one per line of the open Nagrade card: the prize and its description, split where the organizer
// listed several (a new line, a comma, ";" or "+"), each without a leading "i" / "+" and with a capital first letter.
// A decimal comma between digits ("150,50 €", "1,5 kg") is part of the number, not a split.
// "200 € + pehar", "i medalje" → ["200 €", "Pehar", "Medalje"]
export function prizeItems(p: Pick<Prize, "prize" | "description">): string[] {
  return [p.prize, p.description]
    .flatMap((text) => text.split(/\r?\n|[;+]|(?<!\d),|,(?!\d)/))
    .map((item) => item.trim().replace(/^(i|te|plus)\s+/i, "").trim())
    .filter(Boolean)
    .map((item) => item.charAt(0).toLocaleUpperCase("hr") + item.slice(1));
}

// The longest the closed card's list of prize names may be before it says how many prizes there are instead
const SUMMARY_NAMES_MAX = 32;

// The closed Nagrade card's line: "Ukupno 600 € · prva tri mjesta" when every place's prize is an amount in euros, else
// the prizes themselves ("Pehar, Medalje · prva tri mjesta") when there are no descriptions and they fit one short
// line, else how many prizes there are ("7 nagrada · prva tri mjesta"); null without prizes
export function prizeSummary(prizes: Prize[]): string | null {
  if (prizes.length === 0) return null;
  const places = placesLabel(prizes.length);
  const amounts = prizes.map((p) => MONEY.exec(p.prize));
  if (amounts.every((m) => m != null)) {
    const total = amounts.reduce((sum, m) => sum + Number(m![1].replace(",", ".")), 0);
    return `Ukupno ${Number.isInteger(total) ? total : total.toFixed(2).replace(".", ",")} € · ${places}`;
  }
  const items = prizes.flatMap(prizeItems);
  const line = Array.from(new Set(items)).join(", ");
  if (prizes.every((p) => !p.description.trim()) && line.length <= SUMMARY_NAMES_MAX) return `${line} · ${places}`;
  return `${items.length} ${plural(items.length, "nagrada", "nagrade", "nagrada")} · ${places}`;
}

// "22 / 24" with a limit, "22" without one
export function capacityLabel(registered: number, maxTeams: number | null): string {
  return maxTeams == null ? String(registered) : `${registered} / ${maxTeams}`;
}

// The admin's status of a tournament (Turniri list): what it needs next, in the list's words
export type TournamentStatusLabel =
  | {kind: "cancelled"; label: "Otkazan"}
  | {kind: "finished"; label: "Završeno"}
  | {kind: "live"; label: "Uživo"}
  | {kind: "waiting"; label: string}
  | {kind: "open"; label: "Prijave otvorene"}
  | {kind: "closed"; label: "Prijave zatvorene"};

export function tournamentStatus(phase: TournamentPhase, registrationsOpen: boolean, waiting: number): TournamentStatusLabel {
  if (phase === "cancelled") return {kind: "cancelled", label: "Otkazan"};
  if (phase === "finished") return {kind: "finished", label: "Završeno"};
  if (phase === "active") return {kind: "live", label: "Uživo"};
  if (waiting > 0) return {kind: "waiting", label: `Lista čekanja · ${waiting}`};
  return registrationsOpen ? {kind: "open", label: "Prijave otvorene"} : {kind: "closed", label: "Prijave zatvorene"};
}
