// Who plays tonight's next Kolo in a league, and how Novo kolo counts and filters the teams (DECISIONS 146): a team
// plays when it is here and has no ban, with a start time or without one, an inactive team too. A banned team's
// arrival doesn't count (DECISIONS 145: it can't play, so its arrival says nothing): it is never Tu, its Dolazak says
// Nije potvrdila. On a night for selected teams (DECISIONS 147) a team plays only while it is on the night's list: one
// off it keeps its arrival, which counts again once it is back on. Framework free so it can be unit tested; Novo kolo,
// the league's navy card and the place cards on Večer lige count with it.

import {PlayBan} from "@/app/_lib/bans";
import {arrivalStatus, ArrivalStatusView, teamTag} from "@/app/_lib/ui/teamTag";
import {matchesQuery, plural} from "@/app/_lib/ui/text";
import type {LeagueArrivalView} from "@/app/_interfaces/leagueArrival";

type Arrivals = Readonly<Record<number, LeagueArrivalView>> | null | undefined;
// Treseta: a league team carries no ban (no league bans), so a team is only an id here, with a ban where it has one
type Banned = {id?: number; ban?: PlayBan | null};
// tonight's list (LeagueArrivals.list's teams); null or left out: every team of the league plays tonight
export type TonightList = ReadonlySet<number> | null | undefined;

export const onList = (list: TonightList, teamId: number) => list == null || list.has(teamId);
// the list of tonight's arrivals as a set (null: every team plays)
export const tonightList = (arrivals: {list?: {team_ids: readonly number[]} | null} | null | undefined): TonightList => (arrivals?.list ? new Set(arrivals.list.team_ids) : null);

export function playsTonight(team: Banned & {id: number}, arrival: LeagueArrivalView | undefined, list?: TonightList): boolean {
  return !team.ban && arrival?.here === true && onList(list, team.id);
}

// Dolazak in Novo kolo's table
export function nightArrival(team: Banned, arrival: LeagueArrivalView | undefined): ArrivalStatusView {
  return arrivalStatus(team.ban ? undefined : arrival);
}

// Novo kolo's filters (Claude Design "Ekipe večeri" K1, K2): every team, the ones that play, the ones on the list that
// don't (not confirmed, gone, banned), the league's inactive ones and, on a night for selected teams, those off its list
export type ArrivalFilter = "all" | "here" | "away" | "inactive" | "offList";

type NightTeam = Banned & {id: number; name: string; players: readonly string[]; active: boolean};

export function inArrivalFilter(team: NightTeam, arrivals: Arrivals, filter: ArrivalFilter, list?: TonightList): boolean {
  const plays = playsTonight(team, arrivals?.[team.id], list);
  if (filter === "here") return plays;
  if (filter === "away") return !plays && onList(list, team.id);
  if (filter === "inactive") return !team.active;
  if (filter === "offList") return !onList(list, team.id);
  return true;
}

// The search over the table: the team's name or one of its players
export function matchesTeam(team: NightTeam, query: string): boolean {
  return matchesQuery(`${team.name} ${team.players.join(" ")}`, query);
}

// The tiles and the filters' counts. notConfirmed: on the list and Dolazak says Nije potvrdila (no Tu smo, nor the
// admin's button); listed: on tonight's list (every team when there is none); offList: off it
export function arrivalCounts(teams: readonly NightTeam[], arrivals: Arrivals, list?: TonightList) {
  const listed = teams.filter((t) => onList(list, t.id));
  const plays = listed.filter((t) => playsTonight(t, arrivals?.[t.id], list)).length;
  return {
    all: teams.length,
    here: plays,
    away: listed.length - plays,
    inactive: teams.filter((t) => !t.active).length,
    notConfirmed: listed.filter((t) => nightArrival(t, arrivals?.[t.id]).state === "none").length,
    listed: listed.length,
    offList: teams.length - listed.length,
  };
}

// How many of these teams play tonight (the navy Novo kolo card, a place's "N tu"); null until the arrivals are here
export function playingCount(teams: readonly (Banned & {id: number})[] | null | undefined, arrivals: Arrivals, list?: TonightList): number | null {
  if (!teams || !arrivals) return null;
  return teams.filter((t) => playsTonight(t, arrivals[t.id], list)).length;
}

// Novo kolo's table on a night for selected teams: the teams on the list first, those off it after them (K2); each part
// keeps the order it came in
export function listedFirst<T extends {id: number}>(teams: readonly T[], list: TonightList): T[] {
  if (list == null) return [...teams];
  return [...teams.filter((t) => list.has(t.id)), ...teams.filter((t) => !list.has(t.id))];
}

// Novo kolo on the phone (Claude Design "Ekipe večeri" M3, DECISIONS 149): beside a team of tonight's list under Ne
// igra, why it sits out: its ban (Zabrana · 8. 1., in red), else its Dolazak (Otišla · 21:12, Nije potvrdila)
export function sitsOutLabel(team: Banned, arrival: LeagueArrivalView | undefined): {label: string; banned: boolean} {
  const tag = teamTag({ban: team.ban});
  return tag ? {label: tag.label, banned: true} : {label: nightArrival(team, arrival).label, banned: false};
}

// Tko igra večeras? on the phone (M4, DECISIONS 149): the Dolazak of a team off tonight's list, shown faded, only when
// it came or left (a team taken off during the night keeps its arrival, 147); null when it never came, so the list's
// outsiders don't each say Nije potvrdila
export function offListArrival(team: Banned, arrival: LeagueArrivalView | undefined): ArrivalStatusView | null {
  const status = nightArrival(team, arrival);
  return status.state === "none" ? null : status;
}

// Under Tko igra večeras when an odd number plays: one team gets the bye (DECISIONS 106); on a night for selected
// teams, how to make it even. null: an even number, or too few to make a Kolo.
export function byeNote(playing: number, list: boolean): string | null {
  if (playing < 3 || playing % 2 === 0) return null;
  const more = list ? " Za paran broj dodaj još jednu ekipu na popis večeri." : "";
  return `${playing} ${plural(playing, "ekipa igra", "ekipe igraju", "ekipa igra")}: jedna dobiva slobodnu rundu.${more}`;
}
