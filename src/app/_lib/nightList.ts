// Ekipe večeri (EKIPE_VECERI_PLAN.md, DECISIONS 147): a league night for the teams on its list only, such as the finale
// of the top 16. A night without a list (selected_only false) is every team's, as before. Teams off the list keep their
// place in the standings; they don't see the night (Početna, Raspored, Natjecanja · Tvoje, Tu smo, Burza) and aren't
// in its Kola. Framework free so it can be unit tested.

import {count, NOUN, plural} from "@/app/_lib/ui/text";

// A night's list as the server reads it: the teams on it and, for who sees the night, the teams already at one of its
// published tables (a team taken off during the night still sees the evening it played). null: every team's night.
export type NightList = {listed: ReadonlySet<number>; played?: ReadonlySet<number>} | null;

export const nightListKey = (leagueId: number, night: string) => `${leagueId}|${night}`;

// The team may play the night's next Kolo as far as the list goes: it is on it, or the night has none
export function onNightList(list: NightList | undefined, teamId: number): boolean {
  return list == null || list.listed.has(teamId);
}

// The team sees the night: on its list, or it already played one of its tables
export function seesNight(list: NightList | undefined, teamId: number): boolean {
  return onNightList(list, teamId) || (list?.played?.has(teamId) ?? false);
}

// Odaberi prvih N: the first n teams of Ukupni poredak, in its order (teams level on everything are ordered by it too;
// the organizer adds one more by hand)
export function firstOfStandings(order: readonly number[], n: number): number[] {
  return order.slice(0, Math.max(0, n));
}

// "Igra 16 ekipa", "Igraju 3 ekipe" (Datumi; lower: "igra 16 ekipa" inside a line, as Natjecanja's)
export function nightListLabel(teams: number, lower = false): string {
  const verb = plural(teams, "Igra", "Igraju", "Igra");
  return `${lower ? verb.toLowerCase() : verb} ${count(teams, NOUN.ekipa)}`;
}

// The phone's Datumi card of the next night: "Igra 16 odabranih ekipa"
export function selectedTeamsLabel(teams: number): string {
  return `${plural(teams, "Igra", "Igraju", "Igra")} ${teams} ${plural(teams, "odabrana ekipa", "odabrane ekipe", "odabranih ekipa")}`;
}

// Tu smo, Potvrdi dolazak and Novo kolo refused for teams off the list, named and sorted
export function notOnListRefusal(names: readonly string[]): string {
  const sorted = [...names].sort((a, b) => a.localeCompare(b, "hr"));
  const list = sorted.length > 1 ? `${sorted.slice(0, -1).join(", ")} i ${sorted[sorted.length - 1]}` : (sorted[0] ?? "");
  return sorted.length > 1 ? `Ekipe ${list} nisu na popisu večeri. Prvo ih dodaj na popis.` : `Ekipa ${list} nije na popisu večeri. Prvo je dodaj na popis.`;
}

// A player's Tu smo for a team off the list (the night isn't shown to it, so only an old page asks)
export const OFF_LIST_ERROR = "Vaša ekipa nije na popisu ove večeri.";
// Samo odabrane and a second place don't go together (for now)
export const ONE_PLACE_ERROR = "Večer samo za odabrane ekipe igra se na jednom mjestu.";
export const TOO_FEW_ERROR = "Na popisu večeri trebaju biti barem dvije ekipe.";
// Novo kolo's Dodaj and Makni on a night every team plays
export const NO_LIST_ERROR = "Ova večer nije samo za odabrane ekipe.";

// Uredi večer · Tko igra ovu večer (canvas frame 2, M2): the way the night is played, the N of Odaberi prvih N (null:
// the list was picked by hand) and the teams on the list, as the admin is changing them
export type NightListDraft = {selectedOnly: boolean; top: number | null; picked: readonly number[]};
type SavedSelection = {selected_only: boolean; selected_count: number | null; team_ids: readonly number[]};

// The stepper's first N: the finale's 16, or every team of a smaller league
export const DEFAULT_TOP = 16;
export const defaultTop = (teams: number) => Math.max(2, Math.min(DEFAULT_TOP, teams));

const sameIds = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((id) => b.includes(id));

// What Spremi sends for the list (undefined: nothing changed). Back to Sve ekipe lige keeps the stored list (the user,
// 11.12.), so only the way is sent.
export function selectionChange(saved: SavedSelection, draft: NightListDraft): {selected_only: boolean; selected_count?: number | null; team_ids?: number[]} | undefined {
  if (!draft.selectedOnly) return saved.selected_only ? {selected_only: false} : undefined;
  const sameList = saved.selected_count === draft.top && sameIds(saved.team_ids, draft.picked);
  // a list kept from before (back from Sve ekipe lige) as it was: only the way changes
  if (sameList) return saved.selected_only ? undefined : {selected_only: true};
  return {selected_only: true, selected_count: draft.top, team_ids: [...draft.picked]};
}

// Tko igra ovu večer's switch: Sve ekipe lige keeps the draft's list; the first switch to Samo odabrane with no list yet
// takes the first n of Ukupni poredak (order), as Odaberi prvih N; a list there already (kept from before) stays.
export function withWay(draft: NightListDraft, way: "all" | "selected", order: readonly number[], n: number): NightListDraft {
  if (way === "all") return {...draft, selectedOnly: false};
  return draft.picked.length ? {...draft, selectedOnly: true} : {selectedOnly: true, top: n, picked: firstOfStandings(order, n)};
}

// Why Spremi can't send the list (null: it can)
export function draftError(draft: NightListDraft): string | null {
  return draft.selectedOnly && draft.picked.length < 2 ? TOO_FEW_ERROR : null;
}

// "16 / 28 igra" beside Tko igra ovu večer (every team with Sve ekipe lige)
export function nightListCount(draft: NightListDraft, teams: number): string {
  return `${draft.selectedOnly ? draft.picked.length : teams} / ${teams} igra`;
}

// Under Odaberi prvih N: from which night's standings the list is taken (after: the league's last published night)
export function topHelp(after: string | null): string {
  const when = after ? ` (nakon ${dayMonth(after)})` : "";
  return `Uzima poredak kakav je sad${when}. Popis se poslije ne mijenja sam: ekipu dodaješ (npr. za paran broj) ili makneš prekidačem. Ekipa sa zabranom ostaje na popisu i označena je.`;
}

// "16. 12." for a night (YYYY-MM-DD)
function dayMonth(night: string): string {
  const [, m, d] = night.split("-").map(Number);
  return `${d}. ${m}.`;
}
