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

// A team's arrival tonight, as Novo kolo's Dolazak shows it (DECISIONS 146): here ("Tu · 19:42"), not confirmed, or
// gone ("Otišla · 22:10"). title: who did it, for a hover.
export type ArrivalState = "here" | "none" | "left";
export type ArrivalStatusView = {state: ArrivalState; label: string; title?: string};

export function arrivalStatus(a: LeagueArrivalView | undefined): ArrivalStatusView {
  if (a?.here) return {state: "here", label: `Tu · ${leagueClock(new Date(a.arrived_at))}`, title: a.by_admin ? "Označio organizator" : `Potvrdio ${a.by ?? "igrač"}`};
  if (a?.left_at) return {state: "left", label: `Otišla · ${leagueClock(new Date(a.left_at))}`, title: a.left_by_admin ? "Označio organizator" : "Ekipa je stisnula Odlazimo"};
  return {state: "none", label: "Nije potvrdila"};
}

// The one button beside it, the only thing that changes it: Potvrdi dolazak → Otišli (→ Vrati ekipu, if it was a
// mistake). here: what the button makes the team.
export type ArrivalActionView = {label: string; title: string; here: boolean};

export function arrivalAction(state: ArrivalState): ArrivalActionView {
  if (state === "here") return {label: "Otišli", title: "Ekipa je otišla: ne igra sljedeća kola", here: false};
  if (state === "left") return {label: "Vrati ekipu", title: "Vrati ekipu među one koji su tu", here: true};
  return {label: "Potvrdi dolazak", title: "Označi da je ekipa došla", here: true};
}

// Novo kolo's two chips beside a team on the phone: its tag (above) and, after it, whether it came ("Tu · 19:42",
// "Otišla · 22:10", "Nije potvrdila"); fewer than two active players adds "1 igrač" in red (#41, withShortTeam). A
// banned team has its tag only: it can't play, so its arrival says nothing.
export function roundTeamChips(team: {ban?: PlayBan | null; inactive: boolean; activePlayers?: number}, arrival: LeagueArrivalView | undefined): {tag: TeamTag | null; chip: TeamChipView | null} {
  const tag = teamTag(team);
  if (team.ban) return {tag, chip: null};
  const status = arrivalStatus(arrival);
  return {tag, chip: withShortTeam({label: status.label, tone: status.state === "here" ? "green" : "muted", title: status.title}, team.activePlayers, false)};
}
