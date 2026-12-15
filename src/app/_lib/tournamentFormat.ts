import {count, NOUN} from "@/app/_lib/ui/text";

// Format turnira (DECISIONS 157, the rules in FORMAT_TURNIRA_PLAN.md): how a tournament is played.
// - Švicarac: every team plays every Kolo, one standings. Every tournament made before formats came in is one.
// - Švicarac + playoff: Kolos of Swiss in the A standings, from which the last teams drop out after every Kolo from the
//   2nd. The quarter of the playoff that is left in A goes on free; with Repasaž a team that drops out may buy its way
//   into the B standings (per team, paid to the organizer), which give the other three quarters.
// - Grupe + playoff and Playoff come later: the form shows them as "Uskoro" and the server refuses them.
// Phase 1 makes and shows these tournaments; playing one (A and B, the playoff) is phase 2, so until then the server
// refuses its Kolo 1.

export type TournamentFormat = "SWISS" | "SWISS_PLAYOFF" | "GROUPS_PLAYOFF" | "PLAYOFF";

export type FormatInfo = {key: TournamentFormat; name: string; description: string; available: boolean};

// The format cards of Novi turnir, in their order
export const FORMATS: readonly FormatInfo[] = [
  {key: "SWISS", name: "Švicarac", description: "Svi igraju sva kola, jedan poredak. Kao dosad.", available: true},
  {key: "SWISS_PLAYOFF", name: "Švicarac + playoff", description: "Kola švicarca, pa eliminacija. Može s repasažom.", available: true},
  {key: "GROUPS_PLAYOFF", name: "Grupe + playoff", description: "Grupe po rejtingu, pa eliminacija.", available: false},
  {key: "PLAYOFF", name: "Playoff", description: "Samo eliminacija, nositelji po rejtingu.", available: false},
];

export function formatInfo(format: TournamentFormat): FormatInfo {
  return FORMATS.find((f) => f.key === format) ?? FORMATS[0];
}

// Ekipa u playoffu
export const PLAYOFF_SIZES = [4, 8, 16, 32] as const;
// A playoff match is played over an odd number of games, up to this many; it stops as soon as one team has the majority
export const BEST_OF_MAX = 9;
export const REPECHAGE_FEE_MAX = 999;

// A tournament's format as it is stored. Švicarac has no playoff and no repasaž. playoff_best_of: the games of a
// playoff match in each round, the first round first and the final last; third_place_best_of: the match for 3rd place.
// repechage_fee: the price of the repasaž in euros per team (0 without one).
export type FormatSettings = {
  format: TournamentFormat;
  playoff_size: number | null;
  repechage: boolean;
  repechage_fee: number;
  playoff_best_of: number[];
  third_place_best_of: number | null;
};

export const SWISS_SETTINGS: FormatSettings = {format: "SWISS", playoff_size: null, repechage: false, repechage_fee: 0, playoff_best_of: [], third_place_best_of: null};

// The format of a tournament's row (or of anything that carries the same fields)
export function formatSettingsOf(t: FormatSettings): FormatSettings {
  return {
    format: t.format,
    playoff_size: t.playoff_size,
    repechage: t.repechage,
    repechage_fee: t.repechage_fee,
    playoff_best_of: t.playoff_best_of ?? [],
    third_place_best_of: t.third_place_best_of,
  };
}

export const FORMAT_SOON_ERROR = "Ovaj format još nije dostupan.";
export const PLAYOFF_SIZE_ERROR = "Playoff ima 4, 8, 16 ili 32 ekipe.";
export const PLAYOFF_ROUNDS_ERROR = "Švicarac + playoff ima najmanje 2 kola: zadnji ispadaju od 2. kola.";
export const BEST_OF_ERROR = `Broj partija je neparan, od 1 do ${BEST_OF_MAX}.`;
export const BEST_OF_ROUNDS_ERROR = "Upiši broj partija za svaku rundu playoffa.";
export const REPECHAGE_FEE_ERROR = `Cijena repasaža je od 0 do ${REPECHAGE_FEE_MAX} €.`;
export const FORMAT_LOCKED = "Turnir je počeo: format, playoff i repasaž se više ne mijenjaju.";
export const OPEN_SIGNUPS_SWISS_ONLY = "Prijave tijekom cijelog turnira postoje samo za obični Švicarac.";
export const AUTO_PUBLISH_REPECHAGE = "S repasažom kola objavljuješ ti, da stigneš naplatiti repasaž.";
export const maxTeamsBelowPlayoffError = (size: number) => `Najveći broj ekipa je najmanje ${size}, koliko ih ide u playoff.`;
// the server's answer to Složi Kolo 1 of a format that can't be played yet
export const notPlayableError = (format: TournamentFormat) => `${formatInfo(format).name} se još ne igra u aplikaciji.`;

// Whether the organizer may start the format's Kolos (Složi Kolo 1's route): Švicarac, and Švicarac + playoff since its
// screens are done (phase 2, DECISIONS 172). Grupe + playoff and Playoff can't be chosen yet (FORMAT_SOON_ERROR).
export const playable = (format: TournamentFormat) => format === "SWISS" || format === "SWISS_PLAYOFF";

// What is stored for the settings the form sends: Švicarac keeps none of the playoff's, a tournament without repasaž
// has no price for it (the form keeps what was typed while the admin switches back and forth)
export function normalizeFormat(s: FormatSettings): FormatSettings {
  if (s.format === "SWISS") return SWISS_SETTINGS;
  return {...s, repechage_fee: s.repechage ? s.repechage_fee : 0};
}

// The rounds of a playoff, the first first: playoff 16 -> 1/8 finala, 1/4 finala, 1/2 finala, Finale (the user's names
// for the rounds, 14.12., in the form as on the tournament's tabs)
const ROUND_NAMES: Record<number, string> = {32: "1/16 finala", 16: "1/8 finala", 8: "1/4 finala", 4: "1/2 finala", 2: "Finale"};
export const THIRD_PLACE = "Za 3. mjesto";

export function playoffRounds(size: number): string[] {
  const names: string[] = [];
  for (let teams = size; teams >= 2 && ROUND_NAMES[teams]; teams /= 2) names.push(ROUND_NAMES[teams]);
  return names;
}

// The games a playoff match starts with when the admin picks the size: one game until the quarter-final, three in the
// quarter-final and semi-final, five in the final, three for 3rd place (Novi turnir's design)
export function playoffDefaults(size: number): Pick<FormatSettings, "playoff_best_of" | "third_place_best_of"> {
  const bestOf = (teams: number) => (teams === 2 ? 5 : teams <= 8 ? 3 : 1);
  const rounds: number[] = [];
  for (let teams = size; teams >= 2 && ROUND_NAMES[teams]; teams /= 2) rounds.push(bestOf(teams));
  return {playoff_best_of: rounds, third_place_best_of: 3};
}

// The games of a playoff of another size, kept from the final back (the final stays the final): playoff 16's 1, 3, 3, 5
// as playoff 32 are 1, 1, 3, 3, 5, as playoff 8 are 3, 3, 5
export function resizeBestOf(games: number[], size: number): number[] {
  const rounds = playoffDefaults(size).playoff_best_of;
  const kept = games.slice(-rounds.length);
  return rounds.map((d, i) => kept[i - (rounds.length - kept.length)] ?? d);
}

// The line under a round's games: "1 partija", "do 2 pobjede", "do 5 pobjeda"
export function bestOfLabel(games: number): string {
  return games === 1 ? "1 partija" : `do ${count((games + 1) / 2, NOUN.pobjeda)}`;
}

export const validBestOf = (games: number) => Number.isInteger(games) && games >= 1 && games <= BEST_OF_MAX && games % 2 === 1;

// Who goes to the playoff: a quarter from A (free), the rest from B
export function playoffSplit(size: number): {fromA: number; fromB: number} {
  const fromA = Math.floor(size / 4);
  return {fromA, fromB: size - fromA};
}

// What is wrong with a tournament's format, by field (empty: nothing). rounds and maxTeams are the tournament's Broj
// kola and Najveći broj ekipa (null: no limit). Normalized settings (normalizeFormat).
export type FormatErrors = Partial<
  Record<"format" | "playoff_size" | "repechage_fee" | "playoff_best_of" | "third_place_best_of" | "rounds" | "max_teams" | "open_signups" | "auto_publish", string>
>;

// Prijave tijekom cijelog turnira only for a plain Švicarac: a team that signs up late can't come into a playoff's
// Glavna. Automatska kola not with a repasaž: the organizer publishes the Kolos, so they have the time to take the
// repasaž's money first (the user, 14.12.; the playoff of phase 2 runs by itself all the same).
export const openSignupsAllowed = (s: Pick<FormatSettings, "format">) => s.format === "SWISS";
export const autoPublishAllowed = (s: Pick<FormatSettings, "format" | "repechage">) => !(s.format === "SWISS_PLAYOFF" && s.repechage);

// A form's switches after a change of format or repasaž: the ones the format doesn't allow go off
export function withFormatRules<T extends {format: TournamentFormat; repechage: boolean; openSignups: boolean; autoPublish: boolean}>(d: T): T {
  const openSignups = d.openSignups && openSignupsAllowed(d);
  const autoPublish = d.autoPublish && autoPublishAllowed(d);
  return openSignups === d.openSignups && autoPublish === d.autoPublish ? d : {...d, openSignups, autoPublish};
}

export function formatErrors(
  s: FormatSettings,
  {rounds, maxTeams, openSignups = false, autoPublish = false}: {rounds: number; maxTeams: number | null; openSignups?: boolean; autoPublish?: boolean}
): FormatErrors {
  const e: FormatErrors = {};
  if (!formatInfo(s.format).available || formatInfo(s.format).key !== s.format) {
    e.format = FORMAT_SOON_ERROR;
    return e;
  }
  if (openSignups && !openSignupsAllowed(s)) e.open_signups = OPEN_SIGNUPS_SWISS_ONLY;
  if (autoPublish && !autoPublishAllowed(s)) e.auto_publish = AUTO_PUBLISH_REPECHAGE;
  if (s.format === "SWISS") return e;
  const size = s.playoff_size;
  if (size == null || !(PLAYOFF_SIZES as readonly number[]).includes(size)) e.playoff_size = PLAYOFF_SIZE_ERROR;
  else {
    if (maxTeams != null && maxTeams < size) e.max_teams = maxTeamsBelowPlayoffError(size);
    if (s.playoff_best_of.length !== playoffRounds(size).length) e.playoff_best_of = BEST_OF_ROUNDS_ERROR;
  }
  if (!e.playoff_best_of && !s.playoff_best_of.every(validBestOf)) e.playoff_best_of = BEST_OF_ERROR;
  if (s.third_place_best_of == null || !validBestOf(s.third_place_best_of)) e.third_place_best_of = BEST_OF_ERROR;
  if (rounds < 2) e.rounds = PLAYOFF_ROUNDS_ERROR;
  if (!Number.isInteger(s.repechage_fee) || s.repechage_fee < 0 || s.repechage_fee > REPECHAGE_FEE_MAX) e.repechage_fee = REPECHAGE_FEE_ERROR;
  return e;
}

// Whether a change of format would touch what is locked once Kolo 1 is out: the format, the playoff's size and the
// repasaž with its price (the games of the playoff's matches still change)
export function lockedFormatChanged(before: FormatSettings, after: FormatSettings): boolean {
  return before.format !== after.format || before.playoff_size !== after.playoff_size || before.repechage !== after.repechage || before.repechage_fee !== after.repechage_fee;
}

// Ispadanje iz A (the user, 14.12.): nobody drops out after Kolo 1; after every Kolo from the 2nd the last teams of A
// drop out, so that after the last Kolo the playoff's quarter is left. The drops are even (pairs) and as equal as
// they can be, the bigger ones first; only the last drop may be odd, when the number that drops out is odd (an odd
// number of teams, or playoff 4, which takes one team from A). 48 teams, 9 Kolos, playoff 16: 0, 6, 6, 6, 6, 6, 6, 4,
// 4 and 4 are left. A tournament with fewer teams than the quarter drops nobody.
export type ScheduleRow = {kolo: number; playing: number; drops: number};

// total drops spread over cuts Kolos by the rule above: even and as equal as they can be, the bigger first, the last one
// odd when total is. A plan's tail is that rule again for what is left of it, so the plan made again after any Kolo
// played by it is the same plan (phase 2 makes it again when more or fewer teams drop than it said, DECISIONS 160).
export function spreadDrops(total: number, cuts: number): number[] {
  if (cuts <= 0) return [];
  const pairs = Math.floor(total / 2);
  const base = Math.floor(pairs / cuts);
  const bigger = pairs % cuts;
  const drops = Array.from({length: cuts}, (_, i) => 2 * (i < bigger ? base + 1 : base));
  if (total % 2 === 1) drops[cuts - 1] += 1;
  return drops;
}

export function eliminationSchedule(teams: number, rounds: number, playoffSize: number): {rows: ScheduleRow[]; left: number} {
  const keep = playoffSplit(playoffSize).fromA;
  const cuts = Math.max(0, rounds - 1);
  const drops = [0, ...spreadDrops(cuts > 0 ? Math.max(0, teams - keep) : 0, cuts)];
  const rows: ScheduleRow[] = [];
  let playing = teams;
  for (let kolo = 1; kolo <= rounds; kolo++) {
    rows.push({kolo, playing, drops: drops[kolo - 1]});
    playing -= drops[kolo - 1];
  }
  return {rows, left: playing};
}

// Trajanje turnira (the user, 14.12.): Novi turnir's estimate of how long a tournament runs, from Vrijeme partije, Broj
// kola, Partija po kolu and the playoff with the games of its rounds.
// - A Kolo lasts as long as its slowest table, so every game of the Swiss counts its full Vrijeme partije.
// - A playoff match lasts as many games as it takes to win (do 2 pobjede: 2 or 3), and a round as long as its longest
//   match; the final and the match for 3rd place are played at the same time. min and max are the shortest and the
//   longest outcome, avg the expected one between teams of equal strength.
// - A 5-minute break follows every Kolo and playoff round but the last.
export const BREAK_MINUTES = 5;

export type Estimate = {min: number; avg: number; max: number};
export type DurationEstimate = {
  swiss: number;
  // the playoff's games (one after the other, a round counting its longest match) and its minutes; null for Švicarac
  playoff: {games: Estimate; minutes: Estimate} | null;
  breaks: number;
  total: Estimate;
};

const choose = (n: number, k: number) => {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
};

// The chance that a match over bestOf games between equal teams is over after at most `games` games: it ends at game
// l when a team takes its need-th win there, which happens with 2 * C(l - 1, need - 1) / 2^l
function matchOverBy(bestOf: number, games: number): number {
  const need = (bestOf + 1) / 2;
  let p = 0;
  for (let l = need; l <= Math.min(games, bestOf); l++) p += (2 * choose(l - 1, need - 1)) / 2 ** l;
  return p;
}

// The games a round of matches played at the same time lasts: as long as its longest match
function roundGames(bestOfs: number[]): Estimate {
  const min = Math.max(...bestOfs.map((n) => (n + 1) / 2));
  const max = Math.max(...bestOfs);
  const allOverBy = (games: number) => bestOfs.reduce((p, n) => p * matchOverBy(n, games), 1);
  let avg = 0;
  for (let l = min; l <= max; l++) avg += l * (allOverBy(l) - allOverBy(l - 1));
  return {min, avg, max};
}

export function durationEstimate(t: FormatSettings & {rounds: number; matches_per_round: number; game_minutes: number}): DurationEstimate {
  const swiss = t.rounds * t.matches_per_round * t.game_minutes;
  const size = t.format === "SWISS_PLAYOFF" ? t.playoff_size : null;
  const bestOf = size ? t.playoff_best_of : [];
  const games: Estimate = {min: 0, avg: 0, max: 0};
  bestOf.forEach((n, i) => {
    const matches = Array<number>(Math.max(1, size! / 2 ** (i + 1))).fill(n);
    if (i === bestOf.length - 1 && t.third_place_best_of != null) matches.push(t.third_place_best_of);
    const r = roundGames(matches);
    games.min += r.min;
    games.avg += r.avg;
    games.max += r.max;
  });
  const breaks = Math.max(0, t.rounds + bestOf.length - 1) * BREAK_MINUTES;
  const minutes = {min: games.min * t.game_minutes, avg: games.avg * t.game_minutes, max: games.max * t.game_minutes};
  return {
    swiss,
    playoff: bestOf.length ? {games, minutes} : null,
    breaks,
    total: {min: swiss + breaks + minutes.min, avg: swiss + breaks + minutes.avg, max: swiss + breaks + minutes.max},
  };
}

// "17 h 50 min", "7 h", "45 min": to the nearest 5 minutes
export function durationLabel(minutes: number): string {
  const m = Math.round(minutes / 5) * 5;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return h === 0 ? `${rest} min` : rest === 0 ? `${h} h` : `${h} h ${rest} min`;
}

// When a tournament that starts at `start` ("HH:MM") is over after `minutes`, to the nearest 5 minutes: "3:50" and
// whether that is on a later day
export function endClock(start: string, minutes: number): {clock: string; nextDay: boolean} {
  const [h, m] = start.split(":").map(Number);
  const end = h * 60 + m + Math.round(minutes / 5) * 5;
  const day = 24 * 60;
  const t = end % day;
  return {clock: `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`, nextDay: end >= day};
}

// Trajanje turnira as Novi turnir shows it (FA1): a line and its value for the Swiss, the playoff and the breaks, the
// total with its range, and when it ends from Početak (null: no start time)
export type DurationSummary = {
  swiss: {detail: string; value: string};
  playoff: {detail: string; value: string; range: string | null} | null;
  breaks: {detail: string; value: string};
  total: {value: string; range: string | null};
  end: {line: string; range: string | null} | null;
};

export function durationSummary(t: FormatSettings & {rounds: number; matches_per_round: number; game_minutes: number}, start: string | null): DurationSummary {
  const e = durationEstimate(t);
  const about = (x: Estimate) => (x.min === x.max ? durationLabel(x.avg) : `≈ ${durationLabel(x.avg)}`);
  let playoff: DurationSummary["playoff"] = null;
  if (e.playoff && t.playoff_size) {
    const names = playoffRounds(t.playoff_size).map((n) => (n === "Finale" ? "finale" : n.replace(" finala", "")));
    const rounds = names.length > 1 ? `${names.slice(0, -1).join(", ")} i ${names[names.length - 1]}` : names[0];
    const g = e.playoff.games;
    const games = g.min === g.max ? count(g.min, NOUN.partija) : `${g.min} do ${count(g.max, NOUN.partija)}, prosječno ${Math.round(g.avg)}`;
    const m = e.playoff.minutes;
    playoff = {detail: `${rounds}: ${games}`, value: about(m), range: m.min === m.max ? null : `${durationLabel(m.min)} – ${durationLabel(m.max)}`};
  }
  const pauses = e.breaks / BREAK_MINUTES;
  let end: DurationSummary["end"] = null;
  if (start && /^\d{1,2}:\d{2}$/.test(start)) {
    const avg = endClock(start, e.total.avg);
    const night = (x: {nextDay: boolean}) => (x.nextDay ? " iduće noći" : "");
    if (e.total.min === e.total.max) end = {line: `Početak ${start}, kraj oko ${avg.clock}${night(avg)}`, range: null};
    else {
      const [min, max] = [endClock(start, e.total.min), endClock(start, e.total.max)];
      end = {line: `Početak ${start}, kraj oko ${avg.clock}`, range: `između ${min.clock} i ${max.clock}${night(max)}`};
    }
  }
  return {
    swiss: {detail: `${count(t.rounds, NOUN.kolo)} × ${count(t.matches_per_round, NOUN.partija)} × ${t.game_minutes} min`, value: durationLabel(e.swiss)},
    playoff,
    breaks: {detail: pauses ? `${pauses} × ${BREAK_MINUTES} min između kola` : "Bez pauza", value: durationLabel(e.breaks)},
    total: {value: about(e.total), range: e.total.min === e.total.max ? null : `najkraće ${durationLabel(e.total.min)}, najdulje ${durationLabel(e.total.max)}`},
    end,
  };
}
