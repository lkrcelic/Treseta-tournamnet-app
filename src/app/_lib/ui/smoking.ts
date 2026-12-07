import {count, NOUN} from "./text";
import {isByeTeam} from "@/app/_lib/bye";

// The copy of Novo kolo's Pušački stolovi card and the Pušački raspored (design 12g). Framework free so the counts
// can be unit tested.

// when none of the teams counted has a smoker
const NO_SMOKERS = "nijedna ekipa nema pušača";

// The card's line under its title: "Stolovi 1, 2 · 7 pušača u 6 ekipa", "Stol 3 · 1 pušač u 1 ekipi", and
// "Stolovi 1, 2 · nijedna ekipa nema pušača" when no team switched on has one
export function smokingSummary(on: boolean, tables: number[], smokers: number, smokingTeams: number): string {
  if (!on) return "Isključeno · svi stolovi su nepušački";
  if (!tables.length) return "Nije odabran nijedan stol";
  const who = smokingTeams ? `${count(smokers, NOUN.pušač)} u ${count(smokingTeams, NOUN.ekipaLoc)}` : NO_SMOKERS;
  return `${tables.length === 1 ? "Stol" : "Stolovi"} ${tables.join(", ")} · ${who}`;
}

// The plan's line under its title: "2 pušačka stola × 3 kola · 6 ekipa s pušačima"; before tonight's first round
// "Večeras još nema kola · 6 ekipa s pušačima", and when tonight's rounds have no smoking table "Večeras nema
// pušačkih stolova · 3 kola · 6 ekipa s pušačima"
export function planHeading(smokingTables: number, rounds: number, smokingTeams: number): string {
  const teams = smokingTeams ? `${count(smokingTeams, NOUN.ekipa)} s pušačima` : NO_SMOKERS;
  if (!rounds) return `Večeras još nema kola · ${teams}`;
  if (!smokingTables) return `Večeras nema pušačkih stolova · ${count(rounds, NOUN.kolo)} · ${teams}`;
  return `${count(smokingTables, NOUN.pušačkiStol)} × ${count(rounds, NOUN.kolo)} · ${teams}`;
}

// A team's smokers under its name in the plan: "1 pušač", "2 pušača", "bez pušača"
export const smokersLabel = (n: number): string => (n > 0 ? count(n, NOUN.pušač) : "bez pušača");

// A rotation dot: where the team sat in one of tonight's rounds (null: it had no table); round: what the round is
// called ("Kolo 3", "Skica A")
export const roundDotLabel = (round: string, smoking: boolean | null): string =>
  `${round}: ${smoking == null ? "nije za stolom" : smoking ? "pušački stol" : "običan stol"}`;

// A rotation row's Udio, in this league with tonight: "3 / 12" (rounds at a smoking table / rounds at a table)
export const shareText = (smokingRounds: number, rounds: number): string => `${smokingRounds} / ${rounds}`;

// Its tooltip: "3 od 12 kola za pušačkim stolom u ovoj ligi" ("od 1 kola", "od 5 kola": the genitive is "kola" for every
// number)
export const shareTitle = (smokingRounds: number, rounds: number): string => `${smokingRounds} od ${rounds} kola za pušačkim stolom u ovoj ligi`;

// The Propušteno cell's tooltip: "2 večeri s pušačem, bez pušačkog stola"
export const missedTitle = (nights: number): string => `${count(nights, NOUN.večer)} s pušačem, bez pušačkog stola`;

// Skica kola's Pušački stolovi card on a tournament's draft (DECISIONS 127), as Novo kolo's in the league: on when the
// tournament remembers smoking tables, and the tables 1 and 2 picked when it remembers none (the design's default)
export const FIRST_SMOKING_TABLES = [1, 2];

export function smokingStart(remembered: readonly number[]): {on: boolean; picked: number[]} {
  return {on: remembered.length > 0, picked: remembered.length ? [...remembered].sort((a, b) => a - b) : FIRST_SMOKING_TABLES};
}

// What the card sends: the picked tables while it is on, none while it is off. Picks above this Kolo's tables are
// sent too, so a later Kolo with more tables gets them.
export const smokingRequest = (on: boolean, picked: readonly number[]): number[] => (on ? Array.from(new Set(picked)).sort((a, b) => a - b) : []);

// The chips of a Kolo's card: its tables without the bye's (a smoking table is never the bye's)
export const smokingTableCount = (tables: readonly {team1_id: number; team2_id: number}[]): number =>
  tables.filter((t) => !isByeTeam(t.team1_id) && !isByeTeam(t.team2_id)).length;
