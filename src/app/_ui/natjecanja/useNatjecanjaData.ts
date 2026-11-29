"use client";

import {getLeagueNightsAPI} from "@/app/_fetchers/league/nights";
import {useLeagueList} from "@/app/_hooks/useLeagues";
import useMySchedule from "@/app/_hooks/useMySchedule";
import useOpenTable from "@/app/_hooks/useOpenTable";
import {useTournaments} from "@/app/_hooks/useTournaments";
import type {LeagueNightRow} from "@/app/_interfaces/league";
import {leagueDateString, leagueNightString} from "@/app/_lib/dates";
import {nightPlace, nightPlaceIds, type NatLeague} from "@/app/_lib/ui/natjecanja";
import useAuthStore from "@/app/_store/authStore";
import {useCallback, useEffect, useMemo, useState} from "react";

// What Natjecanja (package 3) and Karta (package 4) list, read once for both: the tournaments, every league's nights
// (Raspored's read), the player's own leagues (Igraš, their place on two-place nights) and the open tables (Stol N).
// loading: until all of them are in; errors: what didn't come, each with its retry; reload: everything again (Uživo's
// 30 s tick).
export default function useNatjecanjaData() {
  const signedIn = useAuthStore((s) => s.user != null);
  const {tournaments, error: tournamentsError, reload: reloadTournaments, refresh} = useTournaments();
  const {schedule, error: scheduleError, reload: reloadSchedule} = useMySchedule();
  const {leagues: leagueRead, error: leaguesError} = useLeagueList();
  const leagueList = useMemo(() => leagueRead ?? [], [leagueRead]);
  const {nights, failed, reload: reloadNights} = useLeagueNights(leagueList.map((l) => l.id));
  const leagueTable = useOpenTable("league");
  const tournamentTable = useOpenTable("tournament");
  const today = leagueDateString();
  const night = schedule?.today ?? leagueNightString();

  const leagues: NatLeague[] = useMemo(
    () =>
      leagueList.map((l) => {
        const mine = schedule?.leagues.find((m) => m.league_id === l.id) ?? null;
        return {
          league_id: l.id,
          name: l.name,
          mine: mine != null,
          nights: (nights[l.id] ?? []).map((n) => ({date: n.date, time: n.time, place: nightPlace(n, mine), ...nightPlaceIds(n, mine), rounds: n.rounds})),
        };
      }),
    [leagueList, nights, schedule]
  );

  const nightsIn = leagueList.every((l) => nights[l.id] !== undefined || failed.includes(l.id));
  const loading = (!tournaments && !tournamentsError) || (!leagueRead && !leaguesError) || !nightsIn || (signedIn && !schedule && !scheduleError);
  const reload = useCallback(() => {
    refresh();
    reloadNights();
    reloadSchedule();
    leagueTable.reload();
    tournamentTable.reload();
  }, [refresh, reloadNights, reloadSchedule, leagueTable, tournamentTable]);

  return {
    input: {today, night, tournaments: tournaments ?? [], leagues, leagueTable: leagueTable.table, tournamentTable: tournamentTable.table},
    loading,
    signedIn,
    errors: {
      tournaments: tournamentsError ? {text: tournamentsError, retry: reloadTournaments} : null,
      nights: failed.length > 0 || leaguesError ? {text: "Večeri lige se nisu učitale.", retry: reloadNights} : null,
      schedule: scheduleError ? {text: scheduleError, retry: reloadSchedule} : null,
    },
    reload,
  };
}

// every league's nights (Raspored's read), again on reload()
function useLeagueNights(ids: number[]): {nights: Record<number, LeagueNightRow[]>; failed: number[]; reload: () => void} {
  const key = ids.join(",");
  const [nights, setNights] = useState<Record<number, LeagueNightRow[]>>({});
  // the leagues whose last read failed (a later read that comes back clears it)
  const [failed, setFailed] = useState<number[]>([]);
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  useEffect(() => {
    let cancelled = false;
    for (const id of key ? key.split(",").map(Number) : []) {
      getLeagueNightsAPI(id)
        .then((rows) => {
          if (cancelled) return;
          setNights((n) => ({...n, [id]: rows}));
          setFailed((f) => f.filter((x) => x !== id));
        })
        .catch(() => !cancelled && setFailed((f) => (f.includes(id) ? f : [...f, id])));
    }
    return () => {
      cancelled = true;
    };
  }, [key, nonce]);
  return {nights, failed, reload};
}
