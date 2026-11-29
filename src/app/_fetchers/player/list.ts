import {apiFetch, responseErrorMessage} from "@/app/_fetchers/errorMessage";
import type {AdminPlayerRow} from "@/app/_interfaces/player";

// Igrači for a signed-in player (GET /api/players): the active players, their teams and rating
export async function getPlayersAPI(): Promise<AdminPlayerRow[]> {
  const response = await apiFetch("/api/players", {cache: "no-store"});
  if (!response.ok) throw new Error(await responseErrorMessage(response, "Igrači se nisu učitali."));
  return response.json();
}
