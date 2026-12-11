import {apiFetch, responseErrorMessage} from "@/app/_fetchers/errorMessage";
import {LeagueNightAdd, LeagueNightRow, LeagueNightUpdate, NightSelectionView} from "@/app/_interfaces/league";

// A league's nights with whether each has rounds and when it starts (public)
export async function getLeagueNightsAPI(leagueId: number): Promise<LeagueNightRow[]> {
  const response = await apiFetch(`/api/leagues/${leagueId}/nights`, {cache: "no-store"});
  if (!response.ok) throw new Error(await responseErrorMessage(response, "Večeri lige se nisu učitale."));
  return response.json();
}

// A new night with its own start time and place (null: the league's)
export async function addLeagueNightAPI(leagueId: number, night: LeagueNightAdd): Promise<void> {
  const response = await apiFetch(`/api/leagues/${leagueId}/nights`, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(night),
  });
  if (!response.ok) throw new Error(await responseErrorMessage(response, "Večer nije dodana."));
}

// A night's new date, own start time and place (Uredi večer); any left out stays as it is, null goes back to the
// league's. Returns the night as saved (under its new date when it moved).
export async function updateLeagueNightAPI(leagueId: number, date: string, change: LeagueNightUpdate): Promise<LeagueNightRow> {
  const response = await apiFetch(`/api/leagues/${leagueId}/nights/${date}`, {
    method: "PATCH",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(change),
  });
  if (!response.ok) throw new Error(await responseErrorMessage(response, "Večer nije spremljena."));
  return response.json();
}

// withRounds: a played night goes with its rounds and their results; withArrivals: one teams already said Tu smo for
export async function removeLeagueNightAPI(leagueId: number, date: string, withRounds = false, withArrivals = false): Promise<void> {
  const query = [withRounds && "with_rounds=1", withArrivals && "with_arrivals=1"].filter(Boolean).join("&");
  const response = await apiFetch(`/api/leagues/${leagueId}/nights/${date}${query ? `?${query}` : ""}`, {method: "DELETE"});
  if (!response.ok) throw new Error(await responseErrorMessage(response, "Večer nije uklonjena."));
}

// Uredi večer · Tko igra ovu večer (DECISIONS 147): the night's list and the league's teams in Ukupni poredak's order
export async function getNightSelectionAPI(leagueId: number, date: string): Promise<NightSelectionView> {
  const response = await apiFetch(`/api/leagues/${leagueId}/nights/${date}/selection`, {cache: "no-store"});
  if (!response.ok) throw new Error(await responseErrorMessage(response, "Popis večeri se nije učitao."));
  return response.json();
}
