// The one tag beside a team's name on the admin's lists of teams, in a league and at a tournament (DECISIONS 145):
// its ban ("Zabrana · 8. 1.", "Zabrana · trajno"), else Neaktivna for a team the league marked inactive. When both
// hold the ban is shown, since a banned team can't play at all. Framework free so it can be unit tested.

import {PlayBan, playBanChip, playBanText} from "@/app/_lib/bans";
import {leagueClock} from "@/app/_lib/dates";
import {withShortTeam} from "@/app/_lib/ui/shortTeam";
import type {LeagueArrivalView} from "@/app/_interfaces/leagueArrival";

export type TeamTag = {label: string; tone: "red" | "muted"; title: string};

export function teamTag(team: {ban?: PlayBan | null; inactive?: boolean}): TeamTag | null {
  if (team.ban) return {label: playBanChip(team.ban), tone: "red", title: `${playBanText(team.ban)} · ukida se na stranici ekipe`};
  if (team.inactive) return {label: "Neaktivna", tone: "muted", title: "Neaktivna u ligi: ne ulazi sama u nova kola"};
  return null;
}

export type TeamChipView = {label: string; tone: "green" | "muted" | "red"; title?: string};

// Novo kolo's two chips beside a team: its tag (above) and, after it, on a night with Potvrda dolaska (arrivalNight)
// whether it came ("Tu · 19:42", "Otišla · 22:10", "Nije potvrdila"); fewer than two active players adds "1 igrač" in
// red (#41, withShortTeam). A banned team has its tag only: it can't play, so its arrival says nothing.
export function roundTeamChips(
  team: {ban?: PlayBan | null; inactive: boolean; activePlayers?: number},
  arrivalNight: boolean,
  arrival: LeagueArrivalView | undefined
): {tag: TeamTag | null; chip: TeamChipView | null} {
  const tag = teamTag(team);
  if (team.ban) return {tag, chip: null};
  return {tag, chip: withShortTeam(arrivalNight ? arrivalChip(arrival) : null, team.activePlayers, false)};
}

function arrivalChip(a: LeagueArrivalView | undefined): TeamChipView {
  if (a?.here) return {label: `Tu · ${leagueClock(new Date(a.arrived_at))}`, tone: "green", title: a.by_admin ? "Uključio organizator" : `Potvrdio ${a.by ?? "igrač"}`};
  if (a?.left_at) return {label: `Otišla · ${leagueClock(new Date(a.left_at))}`, tone: "muted", title: a.left_by_admin ? "Isključio organizator" : "Ekipa je stisnula Odlazimo"};
  return {label: "Nije potvrdila", tone: "muted"};
}
