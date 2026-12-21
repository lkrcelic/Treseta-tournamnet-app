import {apiFetch, responseErrorMessage} from "@/app/_fetchers/errorMessage";
import type {
  BlokGameView,
  BlokHistoryGame,
  BlokLineupView,
  BlokPublicView,
  BlokSeriesRow,
  BlokTeamsView,
  SayingAdminRow,
  SayingView,
} from "@/app/_interfaces/blok";
import type {BlokHandInput, BlokTarget, MatchEnd, Pair} from "@/app/_lib/blok/rules";
import type {DeviceMiVi} from "@/app/_lib/blok/device";
import type {DealDir, Seat} from "@/app/_lib/blok/dealer";

// Trešeta blok's requests (REDESIGN_PLAN.md package 5). A refusal carries its status and code: 404 is a partija or serija
// that isn't there, 409 "hands_changed" a hand saved from another phone meanwhile.

export class BlokError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null
  ) {
    super(message);
    this.name = "BlokError";
  }
}

async function send<T>(url: string, method: string, body: unknown, fallback: string): Promise<T> {
  const response = await apiFetch(url, {
    method,
    cache: method === "GET" ? "no-store" : undefined,
    headers: body === undefined ? undefined : {"Content-Type": "application/json"},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    let code: string | null = null;
    try {
      const b = await response.clone().json();
      code = typeof b?.code === "string" ? b.code : null;
    } catch {
      // not JSON
    }
    throw new BlokError(await responseErrorMessage(response, fallback), response.status, code);
  }
  return (response.status === 204 ? null : await response.json()) as T;
}

export const isHandsChanged = (e: unknown) => e instanceof BlokError && e.code === "hands_changed";

export const getBlokSeriesAPI = () => send<BlokSeriesRow[]>("/api/blok/series", "GET", undefined, "Serije se nisu učitale.");
// "result": the last finished partija (the win screen Blok's row opens) instead of the one on the scorepad
export const getMiViAPI = (which: "current" | "result" = "current") =>
  send<BlokGameView | null>(which === "result" ? "/api/blok/mi-vi?rezultat=1" : "/api/blok/mi-vi", "GET", undefined, "Mi · Vi se nije učitao.");
export const startMiViAPI = (target: BlokTarget, declarations: boolean, dealDir: DealDir, matchEnd: MatchEnd) =>
  send<null>("/api/blok/mi-vi", "POST", {target, declarations, matchEnd, dealDir}, "Mi · Vi nije započet.");
// Tko miješa sljedeću igru?: dealer is a seat as side 1's phone sees the table (tableSeat)
export const setBlokDealingAPI = (gameId: number, dealer: Seat, dealDir: DealDir) => send<null>(`/api/blok/games/${gameId}/dealer`, "PUT", {dealer, dealDir}, "Miješač nije spremljen.");
export const restartMiViAPI = () => send<null>("/api/blok/mi-vi/restart", "POST", undefined, "Partija nije krenula ispočetka.");
export const nextMiViAPI = () => send<null>("/api/blok/mi-vi/next", "POST", undefined, "Partija nije započeta.");
export const importMiViAPI = (device: DeviceMiVi) => send<null>("/api/blok/mi-vi/import", "POST", device, "Mi · Vi nije spremljen.");

export const getBlokGameAPI = (id: number) => send<BlokGameView>(`/api/blok/games/${id}`, "GET", undefined, "Partija se nije učitala.");
export const addBlokHandAPI = (gameId: number, hand: BlokHandInput, expectedHands: number | null) =>
  send<null>(`/api/blok/games/${gameId}/hands`, "POST", {hand, expectedHands}, "Igra nije spremljena.");
export const editBlokHandAPI = (handId: number, hand: BlokHandInput) => send<null>(`/api/blok/hands/${handId}`, "PUT", {hand}, "Igra nije spremljena.");
export const finishBlokGameAPI = (gameId: number) => send<{winner: 1 | 2}>(`/api/blok/games/${gameId}/finish`, "POST", undefined, "Partija nije završena.");

export const getBlokTeamsAPI = () => send<BlokTeamsView>("/api/blok/teams", "GET", undefined, "Ekipe se nisu učitale.");
export const createBlokTeamAPI = (name: string, partnerId: number) => send<{id: number; name: string}>("/api/blok/teams", "POST", {name, partnerId}, "Ekipa nije napravljena.");
export const getBlokLineupAPI = (q: {seriesId: number} | {team1Id: number; team2Id: number}) =>
  send<BlokLineupView>(
    "seriesId" in q ? `/api/blok/lineup?serija=${q.seriesId}` : `/api/blok/lineup?ekipa1=${q.team1Id}&ekipa2=${q.team2Id}`,
    "GET",
    undefined,
    "Igrači se nisu učitali."
  );
export const startTeamSeriesAPI = (body: {team1Id: number; team2Id: number; target: BlokTarget; declarations: boolean; matchEnd: MatchEnd; dealDir: DealDir; players: Pair<Pair<number>>}) =>
  send<{gameId: number}>("/api/blok/series", "POST", body, "Serija nije započeta.");
export const nextTeamGameAPI = (seriesId: number, players: Pair<Pair<number>>) => send<{gameId: number}>(`/api/blok/series/${seriesId}/games`, "POST", {players}, "Partija nije započeta.");
export const getBlokHistoryAPI = () => send<BlokHistoryGame[]>("/api/blok/history", "GET", undefined, "Povijest se nije učitala.");

export const getPublicGameAPI = (publicId: string) => send<BlokPublicView>(`/api/blok/public/games/${encodeURIComponent(publicId)}`, "GET", undefined, "Rezultat se nije učitao.");
export const getPublicSeriesAPI = (publicId: string) => send<BlokPublicView>(`/api/blok/public/series/${encodeURIComponent(publicId)}`, "GET", undefined, "Rezultat se nije učitao.");

export const getSayingTodayAPI = () => send<SayingView | null>("/api/sayings/today", "GET", undefined, "Izreka se nije učitala.");
export const sendSayingAPI = (body: {text: string; suit: SayingView["suit"]; showUsername: boolean}) => send<null>("/api/sayings", "POST", body, "Izreka nije poslana.");
export const getAdminSayingsAPI = () => send<SayingAdminRow[]>("/api/admin/sayings", "GET", undefined, "Izreke se nisu učitale.");
export const decideSayingAPI = (id: number, status: "APPROVED" | "REJECTED") => send<null>(`/api/admin/sayings/${id}`, "PATCH", {status}, "Izreka nije spremljena.");
