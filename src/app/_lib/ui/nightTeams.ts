// Who plays tonight's next Kolo in a league, and how Novo kolo counts and filters the teams (DECISIONS 146): a team
// plays when it is here and has no ban, with a start time or without one, an inactive team too. A banned team's
// arrival doesn't count (DECISIONS 145: it can't play, so its arrival says nothing): it is never Tu, its Dolazak says
// Nije potvrdila. Framework free so it can be unit tested; Novo kolo, the league's navy card and the place cards on
// Večer lige count with it.

import {PlayBan} from "@/app/_lib/bans";
import {arrivalStatus, ArrivalStatusView} from "@/app/_lib/ui/teamTag";
import {matchesQuery} from "@/app/_lib/ui/text";
import type {LeagueArrivalView} from "@/app/_interfaces/leagueArrival";

type Arrivals = Readonly<Record<number, LeagueArrivalView>> | null | undefined;
// Treseta: a league team carries no ban (no league bans), so a team is only an id here, with a ban where it has one
type Banned = {id?: number; ban?: PlayBan | null};

export function playsTonight(team: Banned, arrival: LeagueArrivalView | undefined): boolean {
  return !team.ban && arrival?.here === true;
}

// Dolazak in Novo kolo's table
export function nightArrival(team: Banned, arrival: LeagueArrivalView | undefined): ArrivalStatusView {
  return arrivalStatus(team.ban ? undefined : arrival);
}

// Novo kolo's filters (Claude Design "Ekipe večeri" K1): every team, the ones that play, the ones that don't (not
// confirmed, gone, banned) and the league's inactive ones
export type ArrivalFilter = "all" | "here" | "away" | "inactive";

type NightTeam = Banned & {id: number; name: string; players: readonly string[]; active: boolean};

export function inArrivalFilter(team: NightTeam, arrivals: Arrivals, filter: ArrivalFilter): boolean {
  const plays = playsTonight(team, arrivals?.[team.id]);
  if (filter === "here") return plays;
  if (filter === "away") return !plays;
  if (filter === "inactive") return !team.active;
  return true;
}

// The search over the table: the team's name or one of its players
export function matchesTeam(team: NightTeam, query: string): boolean {
  return matchesQuery(`${team.name} ${team.players.join(" ")}`, query);
}

// The tiles and the filters' counts. notConfirmed: Dolazak says Nije potvrdila (no Tu smo, nor the admin's button)
export function arrivalCounts(teams: readonly NightTeam[], arrivals: Arrivals) {
  const plays = teams.filter((t) => playsTonight(t, arrivals?.[t.id])).length;
  return {
    all: teams.length,
    here: plays,
    away: teams.length - plays,
    inactive: teams.filter((t) => !t.active).length,
    notConfirmed: teams.filter((t) => nightArrival(t, arrivals?.[t.id]).state === "none").length,
  };
}

// How many of these teams play tonight (the navy Novo kolo card, a place's "N tu"); null until the arrivals are here
export function playingCount(teams: readonly (Banned & {id: number})[] | null | undefined, arrivals: Arrivals): number | null {
  if (!teams || !arrivals) return null;
  return teams.filter((t) => playsTonight(t, arrivals[t.id])).length;
}
