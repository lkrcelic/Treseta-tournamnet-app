import {z} from "zod";
import {CUSTOM_HAND_MAX, type Side} from "@/app/_lib/game/scoring";
import type {BlokHand, BlokHandInput as BlokHandInputType, BlokTarget, Pair, SideStats} from "@/app/_lib/blok/rules";
import {BLOK_TARGETS, DEFAULT_MATCH_END, type MatchEnd} from "@/app/_lib/blok/rules";
import {type DealDir, DEFAULT_DEAL_DIR, type Seat} from "@/app/_lib/blok/dealer";
import {SAYING_MAX, SAYING_TOO_LONG} from "@/app/_lib/blok/saying";

// Trešeta blok's requests and answers (Bela's REDESIGN_PLAN.md package 5, on Treseta's hand). Pairs are in the serija's own side order (1, 2);
// viewerSide says which of them is the viewer's, and the screens draw that one on the left.

const target = z.number().int().refine((n) => (BLOK_TARGETS as readonly number[]).includes(n), `Igra se do ${BLOK_TARGETS.join(", ").replace(/, (\d+)$/, " ili $1")}.`);
const id = z.number().int().positive();
const points = z.number().int().min(0).max(CUSTOM_HAND_MAX);
// a side's zvanja on the hand: how many of 3 and of 4 (JSON's keys "3" and "4")
const zvanja = z.object({"3": z.number().int().min(0).max(7), "4": z.number().int().min(0).max(3)});

// Treseta's hand (Bela: game points to 162, zvanja by their points, the trump caller and štiglja)
export const BlokHandRequest = z.object({
  gamePoints: z.tuple([points, points]),
  zvanja: z.tuple([zvanja, zvanja]),
  custom: z.boolean(),
  dosta: z.union([z.literal(1), z.literal(2)]).nullable(),
});

// Upiši igru: the hand and how many hands the scorepad showed when it was opened; another phone's hand saved meanwhile
// makes the server ask first (as at a league table, HandsChangedWarning). null: the player said it is a new hand.
export const BlokHandAddRequest = z.object({hand: BlokHandRequest, expectedHands: z.number().int().min(0).nullable()});
export const BlokHandEditRequest = z.object({hand: BlokHandRequest});

// Tko miješa: the direction of the deal (1 udesno, -1 ulijevo) and a seat (0 Ja … 3 Desni protivnik, side 1's phone)
const dealDir = z.union([z.literal(1), z.literal(-1)]);
const seat = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);

// Kraj partije (Treseta's): left out by an older screen, "s ovim dosta"
const matchEnd = z.enum(["S_OVIM_DOSTA", "NA_PROLAZ"]);

export const BlokSettingsRequest = z.object({target, declarations: z.boolean(), matchEnd: matchEnd.optional(), dealDir: dealDir.optional()});

// Tko miješa sljedeću igru?: the dealer of the next hand and the direction, changed during a partija
export const BlokDealingRequest = z.object({dealer: seat, dealDir});

// two players a side, in side order (Tko igra ovu partiju?)
const lineup = z.tuple([z.tuple([id, id]), z.tuple([id, id])]);
export const BlokLineupRequest = z.object({players: lineup});

// a new team serija from "Ekipe iz aplikacije": the viewer's team, the opponents, the settings and who plays its first
// partija
export const BlokNewSeriesRequest = z.object({team1Id: id, team2Id: id, target, declarations: z.boolean(), matchEnd: matchEnd.optional(), dealDir: dealDir.optional(), players: lineup});

// Kreiraj ekipu in Blok: the viewer and a partner with an account (answer 7)
export const BlokNewTeamRequest = z.object({name: z.string().trim().min(1, "Upiši ime ekipe.").max(100), partnerId: id});

export const SayingRequest = z.object({
  text: z.string().trim().min(1, "Upiši izreku.").max(SAYING_MAX, SAYING_TOO_LONG),
  suit: z.enum(["SPADE", "KOPE", "BATE", "DINARI"]),
  showUsername: z.boolean(),
});
export const SayingDecisionRequest = z.object({status: z.enum(["APPROVED", "REJECTED"])});

export type BlokKindName = "MI_VI" | "TEAMS";

export type BlokSideView = {name: string; teamId: number | null; photoUrl: string | null};

// a row of Serije on Blok's home and in Nova partija's Nastavi seriju
export type BlokSeriesRow = {
  id: number;
  kind: BlokKindName;
  target: number;
  declarations: boolean;
  sides: Pair<BlokSideView>;
  viewerSide: Side;
  // the partije each side won, and their points
  tally: Pair<number>;
  points: Pair<number>;
  createdAt: string;
  lastPlayedAt: string;
  // the unfinished partija with at least one hand
  open: {gameId: number; score: Pair<number>; hands: number; playedAt: string} | null;
  // the last finished partija (its win screen), null while none is; 0 on a guest's phone, whose partije have no id
  lastGameId: number | null;
};

export type BlokHandView = BlokHand & {id: number};
export type BlokPlayerView = {id: number; name: string; username: string; side: Side; photoUrl: string | null};

export type BlokSeriesView = {
  id: number;
  kind: BlokKindName;
  target: number;
  declarations: boolean;
  // Kraj partije (Treseta's): "s ovim dosta" or "na prolaz"
  matchEnd: MatchEnd;
  // Tko miješa: 1 udesno, -1 ulijevo
  dealDir: DealDir;
  publicId: string | null;
  sides: Pair<BlokSideView>;
  viewerSide: Side;
  tally: Pair<number>;
  points: Pair<number>;
  // the win screen's Ukupno: the stats of every finished partija (all zero while the partija is open, issue 148)
  stats: Pair<SideStats>;
  games: number;
};

// a partija on the scorepad and its win screen
export type BlokGameView = {
  id: number;
  publicId: string | null;
  series: BlokSeriesView;
  hands: BlokHandView[];
  score: Pair<number>;
  // set once Završi partiju closed it
  winner: Side | null;
  finishedAt: string | null;
  players: BlokPlayerView[];
  stats: Pair<SideStats>;
  // Tko miješa: the seat that deals the next hand, as side 1's phone sees the table (viewerSeat turns it for side 2);
  // null on a partija from before Tko miješa
  dealer: Seat | null;
};

// Ekipe iz aplikacije: the viewer's teams and every other team, with the tally of all serije against each other
export type BlokTeamView = {id: number; name: string; players: number; photoUrl: string | null};
export type BlokTeamsView = {mine: BlokTeamView[]; others: BlokTeamView[]; pairs: {a: number; b: number; wins: Pair<number>; lastPlayedAt: string}[]};

// Tko igra ovu partiju?: both teams' players and who is suggested
export type BlokLineupView = {
  sides: Pair<{team: BlokTeamView; players: {id: number; name: string; username: string; photoUrl: string | null}[]}>;
  suggested: Pair<number[]>;
  // the side the viewer plays on (1 on a new serija: their team is team1)
  viewerSide: Side;
};

// a finished team partija in Povijest
export type BlokHistoryGame = {
  id: number;
  publicId: string;
  seriesId: number;
  finishedAt: string;
  first: boolean;
  target: number;
  declarations: boolean;
  sides: Pair<BlokSideView>;
  viewerSide: Side;
  score: Pair<number>;
  tallyAfter: Pair<number>;
};

// the public result page (answer 9): a partija or a serija's Ukupno, by its unguessable id
export type BlokPublicView = {
  kind: "game" | "series";
  target: number;
  declarations: boolean;
  sides: Pair<{name: string}>;
  // the partija's score, or each side's points over the serija
  score: Pair<number>;
  tally: Pair<number>;
  stats: Pair<SideStats>;
  winner: Side | null;
  lastPlayedAt: string;
};

export type SayingView = {text: string; suit: "SPADE" | "KOPE" | "BATE" | "DINARI"; username: string | null};
export type SayingAdminRow = {
  id: number;
  text: string;
  suit: SayingView["suit"];
  author: string | null;
  username: string | null;
  showUsername: boolean;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  decidedAt: string | null;
};

// The requests as the services take them (zod's own types leave the fields optional under this project's settings)
type Lineup = Pair<Pair<number>>;
const pairOf = <T>(p: readonly unknown[]): Pair<T> => [p[0] as T, p[1] as T];
const countsOf = (z: {"3"?: number; "4"?: number}) => ({3: z["3"] ?? 0, 4: z["4"] ?? 0});
const handOf = (h: z.infer<typeof BlokHandRequest>): BlokHandInputType => ({
  gamePoints: pairOf<number>(h.gamePoints),
  zvanja: [countsOf(h.zvanja[0]), countsOf(h.zvanja[1])],
  custom: h.custom ?? false,
  dosta: h.dosta ?? null,
});
const lineupOf = (p: z.infer<typeof lineup>): Lineup => [pairOf<number>(p[0] as unknown[]), pairOf<number>(p[1] as unknown[])];

export function parseHandAdd(raw: unknown): {hand: BlokHandInputType; expectedHands: number | null} {
  const r = BlokHandAddRequest.parse(raw);
  return {hand: handOf(r.hand), expectedHands: r.expectedHands ?? null};
}
export const parseHandEdit = (raw: unknown): BlokHandInputType => handOf(BlokHandEditRequest.parse(raw).hand);
export const parseLineup = (raw: unknown): Lineup => lineupOf(BlokLineupRequest.parse(raw).players);
export function parseNewSeries(raw: unknown): {
  team1Id: number;
  team2Id: number;
  target: BlokTarget;
  declarations: boolean;
  matchEnd: MatchEnd;
  dealDir: DealDir;
  players: Lineup;
} {
  const r = BlokNewSeriesRequest.parse(raw);
  return {
    team1Id: r.team1Id,
    team2Id: r.team2Id,
    target: r.target as BlokTarget,
    declarations: r.declarations,
    matchEnd: r.matchEnd ?? DEFAULT_MATCH_END,
    dealDir: (r.dealDir ?? DEFAULT_DEAL_DIR) as DealDir,
    players: lineupOf(r.players),
  };
}
export function parseSettings(raw: unknown): {target: BlokTarget; declarations: boolean; matchEnd: MatchEnd; dealDir: DealDir} {
  const r = BlokSettingsRequest.parse(raw);
  return {target: r.target as BlokTarget, declarations: r.declarations, matchEnd: r.matchEnd ?? DEFAULT_MATCH_END, dealDir: (r.dealDir ?? DEFAULT_DEAL_DIR) as DealDir};
}
export function parseDealing(raw: unknown): {dealer: Seat; dealDir: DealDir} {
  const r = BlokDealingRequest.parse(raw);
  return {dealer: r.dealer as Seat, dealDir: r.dealDir as DealDir};
}
export function parseNewTeam(raw: unknown): {name: string; partnerId: number} {
  const r = BlokNewTeamRequest.parse(raw);
  return {name: r.name, partnerId: r.partnerId};
}
export function parseSaying(raw: unknown): {text: string; suit: SayingView["suit"]; showUsername: boolean} {
  const r = SayingRequest.parse(raw);
  return {text: r.text, suit: r.suit, showUsername: r.showUsername};
}
export const parseSayingDecision = (raw: unknown): "APPROVED" | "REJECTED" => SayingDecisionRequest.parse(raw).status;
