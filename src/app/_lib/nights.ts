import {leagueNightString} from "@/app/_lib/dates";
// League nights (Upravljanje ligom · Datumi, Nova liga, Raspored, Burza igrača). Framework free so they can be unit
// tested.
import {count, NOUN, plural} from "@/app/_lib/ui/text";

// The most nights a league can have: a weekly league over two seasons, so a mistyped year can't fill thousands
export const MAX_NIGHTS = 120;

const DAY_MS = 86_400_000;
const WEEKDAYS_SHORT = ["ned", "pon", "uto", "sri", "čet", "pet", "sub"];

const isoOf = (time: number) => new Date(time).toISOString().slice(0, 10);

// A real day as YYYY-MM-DD ("2026-02-31" isn't one, though Date.parse rolls it over to March)
export const isIsoDate = (v: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const time = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(time) && isoOf(time) === v;
};

function utcTime(iso: string): number | null {
  return isIsoDate(iso) ? Date.parse(`${iso}T00:00:00Z`) : null;
}

// Every play day from the start date to the end date, both included. playDay: 0 = Monday ... 6 = Sunday, as
// League.play_day. Empty when any of the three is missing or the end is before the start.
export function generateNights(start: string | null | undefined, end: string | null | undefined, playDay: number | null | undefined): string[] {
  if (!start || !end || playDay == null) return [];
  const from = utcTime(start);
  const to = utcTime(end);
  if (from == null || to == null || to < from) return [];
  // getUTCDay counts from Sunday
  const weekday = (playDay + 1) % 7;
  let time = from + ((weekday - new Date(from).getUTCDay() + 7) % 7) * DAY_MS;
  const nights: string[] = [];
  while (time <= to && nights.length < MAX_NIGHTS) {
    nights.push(isoOf(time));
    time += 7 * DAY_MS;
  }
  return nights;
}

// Dodaj večer's date to start with: the league's play day after its last night, today at the earliest ("" without a
// play day)
export function suggestedNightDate(nights: string[], today: string, playDay: number | null | undefined): string {
  if (playDay == null) return "";
  const last = nights.reduce((a, b) => (b > a ? b : a), "");
  const lastTime = last ? utcTime(last) : null;
  const from = lastTime != null && last >= today ? isoOf(lastTime + DAY_MS) : today;
  const fromTime = utcTime(from);
  return fromTime == null ? "" : (generateNights(from, isoOf(fromTime + 6 * DAY_MS), playDay)[0] ?? "");
}

// The nights without repeats, in date order
export function sortNights(nights: string[]): string[] {
  return Array.from(new Set(nights)).sort();
}

// "uto 13. 10." (Raspored, Burza)
export function nightLabel(iso: string): string {
  const time = utcTime(iso);
  if (time == null) return iso;
  const d = new Date(time);
  return `${WEEKDAYS_SHORT[d.getUTCDay()]} ${d.getUTCDate()}. ${d.getUTCMonth() + 1}.`;
}

const WEEKDAYS_TILE = ["NED", "PON", "UTO", "SRI", "ČET", "PET", "SUB"];
const MONTHS_TILE = ["SIJ", "VEL", "OŽU", "TRA", "SVI", "LIP", "SRP", "KOL", "RUJ", "LIS", "STU", "PRO"];

// The date tile of a tournament card (Turniri): "SUB", "31", "LIS"; null for anything but a real day
export function dateTile(iso: string): {weekday: string; day: string; month: string} | null {
  const time = utcTime(iso);
  if (time == null) return null;
  const d = new Date(time);
  return {weekday: WEEKDAYS_TILE[d.getUTCDay()], day: String(d.getUTCDate()), month: MONTHS_TILE[d.getUTCMonth()]};
}

// A night's start time: a wall-clock "HH:MM" from 00:00 to 23:59, as League.start_time and LeagueNight.start_time
export const isStartTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

// When a night starts: its own time, else the league's, else none
export function effectiveTime(own: string | null | undefined, leagueTime: string | null | undefined): string | null {
  return own || leagueTime || null;
}

// Where a night is played: a place from Lokacije (id), its name, its address and a Google Maps link (both optional)
export type NightLocation = {id?: number; name: string; address: string | null; url: string | null};

// A Location row as a league, a night or a tournament selects it (LOCATION_SELECT)
export type LocationRow = {location_id: number; name: string; address: string | null; url: string | null};
export const LOCATION_SELECT = {select: {location_id: true, name: true, address: true, url: true}} as const;

// A place as the screens use it, or null
export function placeOf(row: LocationRow | null | undefined): NightLocation | null {
  return row ? {id: row.location_id, name: row.name, address: row.address || null, url: row.url || null} : null;
}

// A league's or a night's own place (its `location`), or null: a night without one of its own uses the league's
export function locationOf(row: {location?: LocationRow | null}): NightLocation | null {
  return placeOf(row.location);
}

// A night's second place (Druga lokacija, its `secondLocation`), or null: a one-place night
export function secondLocationOf(row: {secondLocation?: LocationRow | null}): NightLocation | null {
  return placeOf(row.secondLocation);
}

// Where a night is played: its own place, else the league's, else none
export function effectiveLocation(night: {location?: LocationRow | null}, league: {location?: LocationRow | null}): NightLocation | null {
  return locationOf(night) ?? locationOf(league);
}

// Only http(s) links are shown as links (a "javascript:" link would run on a click)
export const isSafeUrl = (v: string | null | undefined) => !!v && /^https?:\/\//i.test(v.trim());

// "19:30 · Caffe bar Kartaš", "19:30", "Caffe bar Kartaš", or null when there is neither (Datumi, Raspored, Početna);
// a night at two places names both, "19:30 · Kartaš · Lanterna"
export function gatheringLabel(time: string | null | undefined, loc: NightLocation | null | undefined, second?: NightLocation | null): string | null {
  return [time, loc?.name, second?.name].filter(Boolean).join(" · ") || null;
}

// Datumi's hint of the league's defaults, in the words of a night's sheet: "Zadano: okupljanje 18:30, početak 19:00 ·
// Buffet HAŠK.", "Zadano: početak 19:00 · Buffet HAŠK." for a league without an Okupljanje; null when it has nothing
export function leagueDefaultsHint(gathering: string | null | undefined, start: string | null | undefined, loc: NightLocation | null | undefined): string | null {
  const times = [gathering && `okupljanje ${gathering}`, start && `početak ${start}`].filter(Boolean).join(", ");
  const label = [times, loc?.name].filter(Boolean).join(" · ");
  return label ? `Zadano: ${label}.` : null;
}

// The league's default Početak (time), Okupljanje (gathering), Kola po večeri (rounds) and place (Podaci), which a night
// without its own follows, and its play day (0 = Monday), which Dodaj večer's date starts on
export type GatheringDefaults = {time: string | null; gathering?: string | null; rounds?: number; location: NightLocation | null; playDay?: number | null};

// The league's defaults from the cached league list (Upravljanje ligom on the desktop and the phone)
export const gatheringDefaults = (
  l: {startTime?: string | null; gatheringTime?: string | null; roundsPerNight?: number; location?: NightLocation | null; playDay?: number | null} | undefined
): GatheringDefaults => ({
  time: l?.startTime ?? null,
  gathering: l?.gatheringTime ?? null,
  rounds: l?.roundsPerNight,
  location: l?.location ?? null,
  playDay: l?.playDay ?? null,
});

// Datumi's hint of the league's defaults: "Zadano: okupljanje 18:30, početak 19:00 · Caffe bar Kartaš." (null: none)
export function defaultGatheringLabel(defaults: GatheringDefaults): string | null {
  return leagueDefaultsHint(defaults.gathering, defaults.time, defaults.location);
}

// The mark of a night with its own time or place, or with two places (Datumi, Raspored): what it says to a screen
// reader; null for a night that follows the league
export function exceptionLabel(ownTime: boolean, ownPlace: boolean, twoPlaces = false): string | null {
  if (twoPlaces) return ownTime ? "Drugo vrijeme i dvije lokacije" : "Dvije lokacije";
  if (ownTime && ownPlace) return "Drugo vrijeme i mjesto";
  if (ownTime) return "Drugo vrijeme";
  return ownPlace ? "Drugo mjesto" : null;
}

// The night's own start time as it is saved: one equal to the league's isn't kept (the night then follows a later
// change of the league's), and an empty one is the league's
// The team's place on a night (Početna): on a two-place night the one Podjela put it at, and none before that
// (LOCATIONS_PLAN.md decision 19); on a one-place night the night's
export function placeOfTeam(
  league: {places: Record<string, NightLocation>; secondPlaces: Record<string, NightLocation>; slots: Record<string, number>},
  night: string
): NightLocation | null {
  const second = league.secondPlaces[night];
  if (!second) return league.places[night] ?? null;
  const slot = league.slots[night];
  return slot === 2 ? second : slot === 1 ? (league.places[night] ?? null) : null;
}

export const ownTimeOf = (time: string | null | undefined, leagueTime: string | null | undefined) => (time && time !== leagueTime ? time : null);

// Two locations are the same place (null: none): the same place of Lokacije, or (without ids) the same fields
export function sameLocation(a: NightLocation | null | undefined, b: NightLocation | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  if (a.id != null && b.id != null) return a.id === b.id;
  return a.name === b.name && (a.address ?? null) === (b.address ?? null) && (a.url ?? null) === (b.url ?? null);
}

// "sri 14. 10. · 19:00" (Raspored, Početna); a night without a time is only its date
export function nightTimeLabel(iso: string, time: string | null | undefined): string {
  return time ? `${nightLabel(iso)} · ${time}` : nightLabel(iso);
}

// A start time in a list column (Upravljanje ligom · Datumi): "19:00", or "—" without one
export const timeLabel = (time: string | null | undefined) => time || "—";

// "uto 13. 10. 2026." (Upravljanje ligom · Datumi)
export function nightLabelLong(iso: string): string {
  const time = utcTime(iso);
  return time == null ? iso : `${nightLabel(iso)} ${new Date(time).getUTCFullYear()}.`;
}

// Obrisati odigranu večer? (Datumi): what goes with a night that has rounds
export function playedNightRemovalText(iso: string, rounds: number): string {
  return `Večer ${nightLabelLong(iso)} ima ${count(rounds, NOUN.odigranoKolo)}. Uz večer se brišu i ${rounds === 1 ? "to kolo" : "sva ta kola"} sa svim upisanim rezultatima, a poredak lige i rejting igrača računaju se ponovno. Ovo se ne može poništiti.`;
}

// Maknuti večer? for a night teams have already said Tu smo for (and not left): it is gone from their Početna;
// the long label ends the sentence with its own full stop
export function arrivalsNightRemovalText(iso: string, arrivals: number): string {
  return `${count(arrivals, NOUN.ekipa)} ${plural(arrivals, "je potvrdila", "su potvrdile", "je potvrdilo")} dolazak na večer ${nightLabelLong(iso)} Ako je makneš, igrači je više neće vidjeti na Početnoj ni u Rasporedu.`;
}

// Removing a night asks first when it isn't empty: its published rounds go with it, or teams have already said Tu smo
// for it. An empty night goes at once (DECISIONS: Upravljanje ligom on the phone).
export function nightRemovalAsks(night: {played: boolean; arrivals: number}): boolean {
  return night.played || night.arrivals > 0;
}

// What Datumi asks before removing a night that isn't empty: the title, the warning and the red action
export function nightRemovalQuestion(night: {date: string; played: boolean; rounds: number; arrivals: number}): {title: string; text: string; action: string} {
  if (night.played) return {title: "Obrisati odigranu večer?", text: playedNightRemovalText(night.date, night.rounds), action: "Obriši večer i kola"};
  return {title: "Maknuti večer?", text: arrivalsNightRemovalText(night.date, night.arrivals), action: "Makni večer"};
}

// The next night (tonight counts as next), or -1 when the season is over; nights are in date order
export function nextNightIndex(nights: string[], today: string): number {
  return nights.findIndex((n) => n >= today);
}

export type NightStatus = "played" | "notPlayed" | "next" | "upcoming";

// A past night was played when it has rounds; the next night is the first from today on
export function nightStatus(night: string, isNext: boolean, today: string, hasRounds: boolean): NightStatus {
  if (night < today) return hasRounds ? "played" : "notPlayed";
  return isNext ? "next" : "upcoming";
}

// The status pill of a night in Upravljanje ligom · Datumi
export const NIGHT_STATUS_LABEL: Record<NightStatus, string> = {
  played: "Odigrano",
  notPlayed: "Nije odigrano",
  next: "Sljedeća",
  upcoming: "Nadolazi",
};

// The pills of Raspored: past nights, the next one (tonight on a league night) and the season's last one
export type RasporedPill = "played" | "notPlayed" | "tonight" | "next" | "last";

export const RASPORED_PILL: Record<RasporedPill, string> = {
  played: "Odigrano",
  notPlayed: "Nije odigrano",
  tonight: "Večeras",
  next: "Sljedeća",
  last: "Zadnja",
};

// A night's pill in Raspored, as nightStatus; isLast: the season's last night. null for a future night that is
// neither the next nor the last one.
export function rasporedPill(night: string, isNext: boolean, isLast: boolean, today: string, hasRounds: boolean): RasporedPill | null {
  const status = nightStatus(night, isNext, today, hasRounds);
  if (status === "next") return night === today ? "tonight" : "next";
  if (status === "upcoming") return isLast ? "last" : null;
  return status;
}

// "6 odigrano · još 10" (Upravljanje ligom · Datumi): nights with rounds, and nights from today on; after the season
// only "6 odigrano"
export function nightsSummaryLabel(played: number, toGo: number): string {
  const playedLabel = count(played, NOUN.odigrana);
  return toGo > 0 ? `${playedLabel} · još ${toGo}` : playedLabel;
}

// "još 10 večeri do kraja sezone"; a league with no nights at all (total 0, a new league without Dan igranja) hasn't
// started its season (#65)
export function nightsLeftLabel(left: number, total?: number): string {
  if (total === 0) return "Još nema večeri";
  if (left === 0) return "Sezona je završila";
  return `još ${count(left, NOUN.večer)} do kraja sezone`;
}

// "16 večeri · 6 odigrano"
export function nightsCountLabel(total: number, played: number): string {
  return `${count(total, NOUN.večer)} · ${count(played, NOUN.odigrana)}`;
}

// A guest's Početna · Liga ("Gost i poziv" G2): which night of the season comes next ("Večer 9 od 14", tonight counts)
// and when it is; after the last night, "Sezona je završila" and no next night
export function seasonGlance(nights: {date: string; time: string | null}[], today: string): {label: string; next: {date: string; time: string | null} | null} {
  if (nights.length === 0) return {label: "Još nema večeri", next: null};
  const i = nextNightIndex(nights.map((n) => n.date), today);
  if (i < 0) return {label: "Sezona je završila", next: null};
  return {label: `Večer ${i + 1} od ${nights.length}`, next: nights[i]};
}

// Datumi's "today": the league night, not the calendar day, so tonight's night is still tonight's until 08:00 (DECISIONS
// 104; the user, 30.11.: after midnight it isn't Prošla)
export function datesToday(now: Date = new Date()): string {
  return leagueNightString(now);
}

// Whether a night's time and place can still change in Datumi: one with rounds or one that has passed keeps them
export const nightEditable = (n: {played: boolean; date: string}, today: string) => !n.played && n.date >= today;
