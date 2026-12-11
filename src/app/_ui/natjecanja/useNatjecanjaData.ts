"use client";

import {getMyNightPlacesAPI} from "@/app/_fetchers/burza";
import {getLeagueNightsAPI} from "@/app/_fetchers/league/nights";
import {useLeagueList} from "@/app/_hooks/useLeagues";
import useMySchedule from "@/app/_hooks/useMySchedule";
import useOpenTable from "@/app/_hooks/useOpenTable";
import {useTournaments} from "@/app/_hooks/useTournaments";
import type {MyNightPlace} from "@/app/_interfaces/burza";
import type {LeagueNightRow} from "@/app/_interfaces/league";
import {leagueDateString, leagueNightString} from "@/app/_lib/dates";
import {type NatLeague, nightPlace, nightPlaceIds, notHereNight} from "@/app/_lib/ui/natjecanja";
import useAuthStore from "@/app/_store/authStore";
import {useCallback, useEffect, useMemo, useRef, useState} from "react";

// What Natjecanja (package 3) and Karta (package 4) list, read once for both: the tournaments, every league's nights
// (Raspored's read), the player's own leagues (Igraš, their place on two-place nights) and the open tables (Stol N).
// loading: until all of them are in; errors: what didn't come, each with its retry; reload: everything again (Uživo's
// 30 s tick). places: also the player's team's place on each past night it played (Završeno only: it reads every
// such night's table).
export default function useNatjecanjaData({places: wantPlaces = false}: {places?: boolean} = {}) {
  const signedIn = useAuthStore((s) => s.user != null);
  const {tournaments, error: tournamentsError, reload: reloadTournaments, refresh} = useTournaments();
  const {schedule, error: scheduleError, reload: reloadSchedule} = useMySchedule();
  const {leagues: leagueRead, error: leaguesError} = useLeagueList();
  const leagueList = useMemo(() => leagueRead ?? [], [leagueRead]);
  const {nights, failed, reload: reloadNights} = useLeagueNights(leagueList.map((l) => l.id));
  const night = schedule?.today ?? leagueNightString();
  // the leagues whose night tonight is played out: their place comes with the next read of the places, which waits
  // for the nights (so it isn't read once before they come and again after)
  const overTonight = leagueList
    .filter((l) => nights[l.id]?.some((n) => n.date === night && n.over))
    .map((l) => l.id)
    .join(",");
  const nightsIn = leagueList.every((l) => nights[l.id] !== undefined || failed.includes(l.id));
  // the leagues answered (or failed: then there are no nights to wait for)
  const leaguesIn = leagueRead != null || leaguesError;
  const myPlaces = useMyNightPlaces(signedIn && wantPlaces && leaguesIn && nightsIn, `${night}|${overTonight}`);
  const leagueTable = useOpenTable("league");
  const tournamentTable = useOpenTable("tournament");
  const today = leagueDateString();

  const leagues: NatLeague[] = useMemo(
    () =>
      leagueList.map((l) => {
        const mine = schedule?.leagues.find((m) => m.league_id === l.id) ?? null;
        return {
          league_id: l.id,
          name: l.name,
          mine: mine != null,
          notHere: notHereNight(mine, night),
          nights: (nights[l.id] ?? []).map((n) => ({
            date: n.date,
            time: n.time,
            place: nightPlace(n, mine),
            ...nightPlaceIds(n, mine),
            rounds: n.rounds,
            over: n.over,
            teams: n.teams,
            // a night for selected teams (DECISIONS 147): the player's schedule has it only when their team is on the list
            list: n.selected_only ? {count: n.selected ?? 0, top: n.selected_count} : null,
            onList: mine != null && mine.nights.includes(n.date),
            myPlace: myPlaces.places?.get(`${l.id}|${n.date}`) ?? null,
          })),
        };
      }),
    [leagueList, nights, schedule, night, myPlaces.places]
  );

  const loading =
    (!tournaments && !tournamentsError) ||
    (!leagueRead && !leaguesError) ||
    !nightsIn ||
    (signedIn && !schedule && !scheduleError) ||
    (signedIn && wantPlaces && !myPlaces.places && !myPlaces.error);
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
      // Završeno's own: the other tabs don't show places
      places: wantPlaces && myPlaces.error ? {text: myPlaces.error, retry: myPlaces.reload} : null,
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

// the player's place on each past league night they played, by "league|date": read the first time it is wanted while
// mounted (not again on every visit to Završeno: past nights don't change) and again when what is over changes
// (`over`: the night, which moves on at 08:00, and the leagues whose night tonight is played out), and kept for the
// session per player, so a later visit shows the last answer at once while it is read again
let placesCache: {userId: number; places: Map<string, number>} | null = null;

function useMyNightPlaces(wanted: boolean, over: string): {places: Map<string, number> | null; error: string | null; reload: () => void} {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  // who is signed in now: an answer for someone before them is dropped
  const current = useRef(userId);
  current.current = userId;
  const [places, setPlaces] = useState<Map<string, number> | null>(placesCache && placesCache.userId === userId ? placesCache.places : null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  // the read already asked for (player and retry): leaving the tab and coming back doesn't ask again
  const asked = useRef<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!wanted || userId == null) return;
    const key = `${userId}|${nonce}|${over}`;
    if (asked.current === key) return;
    asked.current = key;
    setError(null);
    getMyNightPlacesAPI()
      .then((rows: MyNightPlace[]) => {
        if (current.current !== userId) return;
        const map = new Map(rows.map((r) => [`${r.league_id}|${r.date}`, r.place]));
        placesCache = {userId, places: map};
        if (alive.current) setPlaces(map);
      })
      .catch((e) => alive.current && current.current === userId && setError(e instanceof Error ? e.message : "Mjesta po večerima nisu se učitala."));
  }, [wanted, userId, nonce, over]);
  return {places: places && placesCache?.userId === userId ? places : null, error, reload};
}
