import {apiFetch, responseErrorMessage} from "@/app/_fetchers/errorMessage";

// night (YYYY-MM-DD): Ukupni poredak as it was after that night; left out, as it is now
export async function getLeagueStandingsAPI(leagueId: number, night?: string | null): Promise<unknown> {
  const response = await apiFetch(`/api/leagues/${leagueId}/standings${night ? `?date=${night}` : ""}`);

  if (!response.ok) {
    throw new Error(await responseErrorMessage(response, "Poredak se nije učitao."));
  }

  return response.json();
}
