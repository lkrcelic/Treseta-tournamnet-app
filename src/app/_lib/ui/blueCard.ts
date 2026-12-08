// Početna's blue card on the phone ("Belatronika — navigacija" 01 A · Početna · sve plave kartice, grupirano;
// DECISIONS 117): one card for a league's night and for a tournament, in every state the frame draws. Only the name
// and the title differ (Sljedeća večer / Sljedeći turnir before the day, Večeras / Turnir danas on it). It has two
// shapes:
// - the night's card: the title (and the date before the day), the competition, the team, the place's row, and one box
//   under them (Pozovi ekipu, Potvrda dolaska, Niste potvrdili dolazak, Otišli ste, Javi se adminu…); at the end of the
//   team's evening or tournament, its own numbers instead of the place (Kraj večeri, Kraj turnira)
// - the table's card: the STOL chip, the Kolo, the two teams or a line, and a big word (Započni igru, Krećemo uskoro,
//   Sljedeći stol, Čekate mjesto, Isključeni), with Odlazimo under it
// The rules behind the states are the league's (leagueArrival.ts, homeCard.ts) and the tournament's (tournamentDay.ts,
// the arrival service); this only picks which card says it. Framework free so it can be unit tested.

import {homeCard} from "@/app/_lib/homeCard";
import {changeTone, formatChange} from "@/app/_lib/ui/ratings";
import type {LeagueArrivalPhase} from "@/app/_lib/leagueArrival";
import {gatheringLabel, isSafeUrl} from "@/app/_lib/nights";
import type {ArrivalPhase} from "@/app/_lib/tournamentDay";

export type BlueState =
  // the night's card
  | "invite" // before the day: Pozovi ekipu (Liga 1–3, Turnir 2–3)
  | "plain" // on the day without Potvrda dolaska (a night or tournament with no start time): no box
  | "arrivalSoon" // on the day before the window: Potvrda dolaska od 19:00, the button waits (Liga 4)
  | "arrivalOpen" // the window is open: Potvrdite dolazak do 19:30 · Tu smo (Liga 5, Turnir 4)
  | "missed" // started without the team's confirmation: Niste potvrdili dolazak · Tu smo · Želimo uskočiti (Liga 8, Turnir 6)
  | "left" // the team came and left (or was taken out): Otišli ste / Ekipa ne igra · Tu smo · Želimo uskočiti (Liga 9, Turnir 10)
  | "tooLate" // not playing, and the last Kolo is out: no way in any more (Liga 10)
  | "askAdmin" // a two-place night that hasn't placed the team: Javi se adminu (Liga 11)
  | "ban" // the team is banned (not drawn on 01 A: the league's Zabrana box)
  | "end" // the team's table of the place's last Kolo is closed: Kraj večeri (canvas Plave kartice L15)
  // the table's card
  | "starting" // here, before the team's first Kolo: Krećemo uskoro (Turnir 9c)
  | "table" // a table to play or being played: Započni / Nastavi igru (Liga 12–13, Turnir 13)
  | "next" // between tables: the league's Sljedeći stol with the table just played (Liga 14); a tournament's Kolo n uskoro (the user's pick over Turnir 7)
  | "bye" // the team sits out a Kolo: Ovo kolo pauzirate (Liga 15, Turnir 8)
  | "joining" // here after the start, before its first table: Uskačete sljedeće kolo (Liga 15b, Turnir 9)
  | "waiting" // a tournament's waiting list, confirmed: Čekate mjesto (Turnir 11)
  | "excluded" // out of the tournament: Isključeni (Turnir 12)
  | "done"; // a tournament's team played its table of the last Kolo while others still play: Kraj turnira, drawn as the
  // night's card like Kraj večeri (canvas Plave kartice T18, T19)

const TABLE_SHAPE: readonly BlueState[] = ["starting", "table", "next", "bye", "joining", "waiting", "excluded"];

// the state is drawn as the table's card (and the night's card otherwise)
export const isTableShape = (s: BlueState): boolean => TABLE_SHAPE.includes(s);

export type BlueKind = "league" | "tournament";

// The card's title: Sljedeća večer / Sljedeći turnir until the day, Večeras / Turnir danas on it
export function blueTitle(kind: BlueKind, onTheDay: boolean): string {
  if (kind === "league") return onTheDay ? "Večeras" : "Sljedeća večer";
  return onTheDay ? "Turnir danas" : "Sljedeći turnir";
}

// Odlazimo under the table's card: "atTable" while the team plays a table (Odlazimo nakon ovog kola), "between"
// otherwise (Odlazimo); none for a team that can't leave (it didn't come, or the night has no Potvrda dolaska), one out
// of the tournament, and one whose tournament has no Kolo left for it
export function leaveUnder(state: BlueState, canLeave: boolean): "atTable" | "between" | null {
  if (!canLeave || !isTableShape(state) || state === "excluded" || state === "done") return null;
  return state === "table" ? "atTable" : "between";
}

// Which Odlazimo sheet a league team's card opens: the table's (Odlazimo nakon ovog kola) at a table; the leaving one
// once the night has begun, after the start time or once a Kolo is out at the team's place (the server's koloOut,
// DECISIONS 119.8); before both, the one that only takes the confirmation back (the server's withdrawal)
export function leagueLeaveSheet(under: "atTable" | "between", phase: LeagueArrivalPhase | null, kola: number): "atTable" | "between" | "beforeStart" {
  if (under === "atTable") return "atTable";
  return phase === "started" || kola > 0 ? "between" : "beforeStart";
}

// The Lokacija row of the night's card: "19:30 · Kartaš", "Okupljanje od 19:00" under it (no address), and the place's
// map link when it is a safe one
export type PlaceRow = {title: string; sub: string | null; map: string | null};
type Place = {name: string; url: string | null};

function placeRow(time: string | null | undefined, gathering: string | null | undefined, place: Place): PlaceRow {
  return {title: gatheringLabel(time, {...place, address: null}) ?? place.name, sub: gathering ? `Okupljanje od ${gathering}` : null, map: place.url && isSafeUrl(place.url) ? place.url : null};
}

// A league night's row: the team's place (on a two-place night only once Podjela put the team there); a two-place night
// that hasn't placed it says "Lokacija nije potvrđena" before the day and "Lokacija nepoznata" on it (Liga 2, 11),
// without a map; none at Kraj večeri, or for a night without a place
export function leaguePlaceRow(i: {
  time: string | null | undefined;
  gathering: string | null | undefined;
  first: Place | null;
  second: Place | null;
  slot: 1 | 2 | null | undefined;
  tonight: boolean;
  state: BlueState;
}): PlaceRow | null {
  if (i.state === "end" || !i.first) return null;
  if (!i.second) return placeRow(i.time, i.gathering, i.first);
  if (i.slot) return placeRow(i.time, i.gathering, i.slot === 1 ? i.first : i.second);
  const unknown = i.tonight ? "Lokacija nepoznata" : "Lokacija nije potvrđena";
  return {title: [i.time, unknown].filter(Boolean).join(" · "), sub: i.gathering ? `Okupljanje od ${i.gathering}` : null, map: null};
}

// A tournament's row, for a team in or waiting (Turnir 2, 3); none without a place
export function tournamentPlaceRow(t: {start_time: string | null; gathering_time: string | null; location: {name: string | null; url: string | null}}): PlaceRow | null {
  return t.location.name ? placeRow(t.start_time, t.gathering_time, {name: t.location.name, url: t.location.url}) : null;
}

// ---------- the league ----------

export type LeagueCardInput = {
  // the card's night is tonight's (the league night, until 08:00: DECISIONS 104)
  tonight: boolean;
  // the player has a table of this league to play or being played (useOpenTable)
  openTable: boolean;
  // tonight's Potvrda dolaska (MyLeagueArrival); null when the night has no start time, so no confirmation
  arrival: {
    phase: LeagueArrivalPhase;
    // it confirmed Tu smo and hasn't left
    here: boolean;
    // it came and left (Odlazimo, or the admin's switch off)
    left: boolean;
    // the night's last Kolo is out at the team's place: a team that isn't here can't come any more
    lastRound: boolean;
    banned: boolean;
    // a two-place night that hasn't placed the team (asksAdmin)
    askAdmin: boolean;
  } | null;
  // the team's evening at its place (MyLeagueTonight); null when the league doesn't play tonight
  evening: {kola: number; lastTable: {kolo: [number, number]; bye: boolean} | null; lastKoloOut: boolean} | null;
};

// The team's evening at its place is over (Kraj večeri): its table of the place's last Kolo is closed. The schedule
// service reads the team's own numbers for the card only then.
export function eveningOver(e: {lastTable: {kolo: [number, number]} | null; lastKoloOut: boolean}): boolean {
  return e.lastTable != null && e.lastKoloOut && e.lastTable.kolo[0] === e.lastTable.kolo[1];
}

export function leagueCardState(i: LeagueCardInput): BlueState {
  if (!i.tonight) return "invite";
  const a = i.arrival && i.arrival.phase !== "over" ? i.arrival : null;
  const e = i.evening;
  const last = e?.lastTable ?? null;
  // the table, Pauza and Sljedeći stol as homeCard picks them (LOCATIONS_PLAN.md, decision 21); a night whose first
  // Kolo was published before its start time counts as started
  const played = homeCard({
    openTable: i.openTable,
    tonight: e ? {started: a ? a.phase === "started" || e.kola > 0 : e.kola > 0, here: a ? a.here : true, lastTable: last, lastKoloOut: e.lastKoloOut} : null,
    nextNight: true,
  });
  if (played === "table") return "table";
  // Kraj večeri once the team's table of the place's last Kolo is closed, also for a team that left after it
  if (e && eveningOver(e)) return "end";
  if (a?.banned) return "ban";
  if (played === "bye" || played === "next") return played;
  if (!a) return "plain";
  if (a.askAdmin) return "askAdmin";
  if (a.here) return e && e.kola > 0 ? "joining" : "starting";
  if (a.phase === "before") return "arrivalSoon";
  // a team that left once a Kolo was out has left, also before the start time (DECISIONS 119.8)
  if (a.phase === "open" && !(a.left && e && e.kola > 0)) return "arrivalOpen";
  if (a.lastRound) return "tooLate";
  return a.left ? "left" : "missed";
}

// Odlazimo for a league's team: it said Tu smo and hasn't left, the night isn't over and no ban keeps it out
export const leagueCanLeave = (a: {phase: LeagueArrivalPhase; here: boolean; banned: boolean} | null): boolean => a != null && a.here && a.phase !== "over" && !a.banned;

// ---------- the tournament ----------

export type TournamentCardInput = {
  // the tournament's day is still to come (its date after today's calendar day)
  beforeDay: boolean;
  // the player has a table of this tournament to play or being played
  openTable: boolean;
  me: {
    waiting: boolean;
    // its Potvrda dolaska (Tu smo, or the organizer's Označi dolazak)
    arrival: boolean;
    // Aktivna: it plays the next Kolo
    active: boolean;
    excluded: boolean;
    // it joined after the start and plays from this Kolo (Igrate od Kola 3)
    playsFrom: number | null;
  };
  // Potvrda dolaska's window today ("none": the tournament has no start time)
  dayPhase: ArrivalPhase;
  // Kolo 1 is published
  started: boolean;
  // the last Kolo is made: a team that doesn't play can't join any more
  lastKoloMade: boolean;
  // the team's table in the latest published Kolo that seats it: its Kolo, a bye, and whether it is the last Kolo
  last: {kolo: number; bye: boolean; final: boolean} | null;
};

export function tournamentCardState(i: TournamentCardInput): BlueState {
  const {me} = i;
  if (me.excluded) return "excluded";
  if (i.openTable) return "table";
  if (i.beforeDay) return "invite";
  // the start time has passed (the switch made the unconfirmed teams inactive), or Kolo 1 is out
  const closed = i.started || i.dayPhase === "closed";
  if (!closed) {
    if (me.arrival) return me.waiting ? "waiting" : "starting";
    if (i.dayPhase === "before") return "arrivalSoon";
    return i.dayPhase === "open" ? "arrivalOpen" : "plain";
  }
  if (me.waiting) return me.arrival ? "waiting" : i.lastKoloMade ? "tooLate" : "missed";
  if (!me.active) return i.lastKoloMade ? "tooLate" : me.arrival ? "left" : "missed";
  // joined after the start: until its first table of the Kolo it plays from
  if (me.playsFrom != null && !(i.last && i.last.kolo >= me.playsFrom)) return "joining";
  if (i.last) return i.last.final ? "done" : i.last.bye ? "bye" : "next";
  return me.arrival ? "starting" : "plain";
}

// Odlazimo for a tournament's team: one that plays (before the start only once it confirmed: Odlazimo then takes the
// confirmation back), or a waiting team that confirmed; never an excluded one. closed: the start time has passed or
// Kolo 1 is out
export function tournamentCanLeave(me: TournamentCardInput["me"], closed: boolean): boolean {
  if (me.excluded) return false;
  return me.waiting ? me.arrival : me.active && (closed || me.arrival);
}

// The team's latest table among a tournament's published Kolos (Poredak i rezultati): its Kolo and table, the
// opponent, the score (the team's wins first) and whether the opponent is the bye; null before its first table
export function lastTournamentTable<T extends {team1_id: number; team2_id: number; team1_wins: number; team2_wins: number; table_number: number | null}>(
  kolos: {number: number; published: boolean; tables: T[]}[],
  teamId: number | null,
  isBye: (teamId: number) => boolean,
): {kolo: number; table: number | null; opponentSide: 1 | 2; score: [number, number]; bye: boolean; row: T} | null {
  if (teamId == null) return null;
  const published = kolos.filter((k) => k.published).sort((a, b) => b.number - a.number);
  for (const k of published) {
    const row = k.tables.find((t) => t.team1_id === teamId || t.team2_id === teamId);
    if (!row) continue;
    const first = row.team1_id === teamId;
    const other = first ? row.team2_id : row.team1_id;
    return {
      kolo: k.number,
      table: row.table_number,
      opponentSide: first ? 2 : 1,
      score: first ? [row.team1_wins, row.team2_wins] : [row.team2_wins, row.team1_wins],
      bye: isBye(other),
      row,
    };
  }
  return null;
}

// The Kolo a team waiting for a place (or joining) comes into next: the one after the published ones, the tournament's
// last at most
export const nextKoloOf = (published: number, rounds: number): number => Math.max(1, Math.min(published + 1, rounds));

// ---------- Kraj večeri, Kraj turnira ----------

// The team's own record of the night or the tournament: its row of Dnevni poredak / Poredak turnira
export type EndRecord = {wins: number; draws: number; losses: number; point_difference: number};

// What the end card shows (canvas Plave kartice K02, K04; DECISIONS 136): no place, since other tables may still play
// when the team finishes, only the team's own numbers, and the player's rating change over the day in a pill beside the
// team (none until the day's rating history has it). kola: how many Kola the team played out
export function endCard(record: EndRecord | null, ratingChange: number | null | undefined, kola: number) {
  return {
    title: kola === 1 ? "Odigrano jedino kolo" : kola > 1 && kola < 5 ? `Odigrana sva ${kola} kola` : `Odigrano svih ${kola} kola`,
    tiles: record
      ? [
          {label: "Pobjede", value: String(record.wins)},
          {label: "Neriješeno", value: String(record.draws)},
          {label: "Porazi", value: String(record.losses)},
          {label: "Razlika", value: formatChange(record.point_difference)},
        ]
      : null,
    rating: ratingChange == null ? null : {text: formatChange(ratingChange), tone: changeTone(ratingChange)},
  };
}
