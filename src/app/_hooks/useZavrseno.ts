"use client";

import {getPlayerRatingAPI} from "@/app/_fetchers/ratings";
import {getRoundsAPI} from "@/app/_fetchers/round/getRounds";
import useMyTeams from "@/app/_hooks/useMyTeams";
import {TableRow, toTableRows} from "@/app/_lib/ui/tables";
import useAuthStore from "@/app/_store/authStore";
import {useCallback, useEffect, useMemo, useState} from "react";

// Završeno natjecanje (DECISIONS 176): the reads of a league night's start screen and of Moje partije.

// The player's team in a league: undefined while their teams load, null when none of them is in it
export function useMyLeagueTeam(leagueId: number | null): {team_id: number; team_name: string} | null | undefined {
  const {teams, loading} = useMyTeams();
  return useMemo(() => {
    if (leagueId == null) return null;
    if (loading) return undefined;
    const t = teams.find((x) => x.leagueTeams?.some((l) => l.league.league_id === leagueId));
    return t ? {team_id: t.team_id, team_name: t.team_name} : null;
  }, [teams, loading, leagueId]);
}

export type LeagueGame = TableRow & {kolo: number; date: string};

// Every published table of a team in a league, with its Kolo and night, its point difference once closed
export function useLeagueGames(leagueId: number | null, teamId: number | null | undefined) {
  const [tables, setTables] = useState<LeagueGame[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    if (leagueId == null || teamId == null) return;
    setError(null);
    getRoundsAPI({team_id: teamId, league_id: leagueId})
      .then((rounds) => {
        // toTableRows sorts by table: each row finds its round by id for the Kolo and the night
        const byId = new Map(rounds.map((r) => [r.id, r]));
        setTables(
          toTableRows(rounds).flatMap((t) => {
            const r = byId.get(t.id);
            return r ? [{...t, kolo: r.round_number, date: String(r.round_date).slice(0, 10)}] : [];
          })
        );
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Partije se nisu učitale."));
  }, [leagueId, teamId]);
  useEffect(() => {
    setTables(null);
    load();
  }, [load]);
  return {tables, error, reload: load};
}

// The signed-in player's rating change over a day (a league night); null when it isn't rated or nobody is signed in
export function useMyRatingOn(date: string | null): number | null {
  const meId = useAuthStore((s) => s.user?.id ?? null);
  const [change, setChange] = useState<number | null>(null);
  useEffect(() => {
    setChange(null);
    if (meId == null || !date) return;
    let cancelled = false;
    getPlayerRatingAPI(meId)
      .then((d) => {
        if (!cancelled) setChange(d?.history.find((h) => h.night === date)?.change ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [meId, date]);
  return change;
}
