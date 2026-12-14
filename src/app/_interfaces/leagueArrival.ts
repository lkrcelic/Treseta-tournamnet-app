import {Slot} from "@/app/_lib/locations";
import {z} from "zod";

// Potvrda dolaska in the league (DECISIONS #73), as the screens get it

// A team's arrival tonight
export type LeagueArrivalView = {
  // it came and hasn't left: Novo kolo pairs it
  here: boolean;
  // when it came (Tu smo, or the admin's switch), ISO
  arrived_at: string;
  // the player who pressed Tu smo; null when the admin switched it on
  by: string | null;
  by_admin: boolean;
  // Odlazimo, or the admin's switch off; ISO
  left_at: string | null;
  left_by_admin: boolean;
};

// Tonight's window (ISO): Tu smo from opens, the night's start, and the night's end at 08:00
export type LeagueArrivalTimes = {opens: string; start: string; closes: string};

// The player's team on Početna · Večeras: the window and its arrival (null: it hasn't come)
export type MyLeagueArrival = LeagueArrivalTimes & {
  night: string;
  arrival: LeagueArrivalView | null;
  // the night's last round (Kola po večeri) is published at the team's place: a team that isn't here can't come any
  // more (no Tu smo)
  last_round: boolean;
  // the night is played at two places (Liga na dvije lokacije), and the team's place there (1 or 2; null: not
  // assigned yet, so it sees Javi se adminu instead of Tu smo). A one-place night: false and null.
  two_places: boolean;
  slot: Slot | null;
};

// The admin's Novo kolo: its night (tonight's; before Novo kolo opens on a day the league doesn't play, its next night in
// Datumi: DECISIONS 153), its window (null: no start time, so no Tu smo: only the admin's Potvrdi dolazak; DECISIONS
// 146) and the arrival of every team that came (on a two-place night asked for one place: the teams at that place)
export type LeagueArrivals = {
  night: string;
  window: LeagueArrivalTimes | null;
  // Novo kolo opens with the night's Okupljanje (DECISIONS 153): until then (ISO) nothing on it can be changed; null: open
  opens: string | null;
  teams: Record<number, LeagueArrivalView>;
  // Ekipe večeri (DECISIONS 147): tonight is for the teams on its list only (team_ids; top: the N of Odaberi prvih N,
  // null when picked by hand); null: every team of the league plays it
  list: {team_ids: number[]; top: number | null} | null;
};

// Novo kolo's Dodaj and Makni (DECISIONS 147): these teams go on tonight's list or off it, from the next Kolo
export const NightListRequestValidation = z.object({
  team_ids: z.array(z.number().int().positive()).min(1).max(500),
  on: z.boolean(),
});

// A player's Tu smo, or Ipak otkazujemo / Odlazimo (leave), for one of their teams
export const LeagueArrivalRequestValidation = z.object({
  team_id: z.number().int().positive(),
  action: z.enum(["confirm", "leave"]),
});

// The admin's switches in Novo kolo: these teams are here or not
export const LeagueArrivalsRequestValidation = z.object({
  team_ids: z.array(z.number().int().positive()).min(1).max(500),
  here: z.boolean(),
  // the place of a two-place night whose Novo kolo this is: the answer lists its teams
  slot: z.union([z.literal(1), z.literal(2)]).optional(),
});
