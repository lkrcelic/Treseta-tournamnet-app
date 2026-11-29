"use client";

import {getLeagueNightsAPI} from "@/app/_fetchers/league/nights";
import {leagueArrivalAPI} from "@/app/_fetchers/league/arrival";
import {arrivalAPI} from "@/app/_fetchers/tournament";
import useLeagues from "@/app/_hooks/useLeagues";
import useMySchedule from "@/app/_hooks/useMySchedule";
import useOpenTable, {type OpenTable} from "@/app/_hooks/useOpenTable";
import useStartGame from "@/app/_hooks/useStartGame";
import useEvery from "@/app/_hooks/useEvery";
import {useTournaments} from "@/app/_hooks/useTournaments";
import type {MyLeague} from "@/app/_interfaces/burza";
import type {LeagueNightRow} from "@/app/_interfaces/league";
import type {TournamentCard} from "@/app/_interfaces/tournament";
import {leagueDateString, leagueNightString} from "@/app/_lib/dates";
import {homeCard} from "@/app/_lib/homeCard";
import {leagueArrivalPhase} from "@/app/_lib/leagueArrival";
import {dateTile, nightLabel, placeOfTeam} from "@/app/_lib/nights";
import {homeState, nextCompetitions, nightForList, readsEvery30s, type HomeItem, type NextCompetition} from "@/app/_lib/ui/homeStatus";
import {tableKolo} from "@/app/_lib/ui/livePanel";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import useAuthStore from "@/app/_store/authStore";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {NextNightCard, NextNightPlaceholder} from "@/app/_ui/home/HomeCards";
import {useNow} from "@/app/_ui/home/LeagueArrival";
import {LeagueLivePanel, TournamentLivePanel} from "@/app/_ui/home/LivePanels";
import {StartCard} from "@/app/_ui/home/StartCard";
import {ByeCard, NextTableCard} from "@/app/_ui/home/TonightCards";
import InstallSheet from "@/app/_ui/install/InstallSheet";
import {PlayerHeader} from "@/app/_ui/shell/PlayerHeader";
import {PlayerTabBar} from "@/app/_ui/shell/PlayerTabBar";
import {buttonBase, Card, ellipsis, ErrorNote, Screen, SectionLabel} from "@/app/_ui/sp";
import {type ArrivalAction, LEAVE_AT_TABLE, LEAVE_BETWEEN, LEAVE_BETWEEN_TOURNAMENT, LeaveRow} from "@/app/_ui/tournaments/DayParts";
import {NextTournamentCard, TodayCard} from "@/app/_ui/tournaments/PlayerParts";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import {Box} from "@mui/material";
import React, {useEffect, useMemo, useRef, useState} from "react";

// Početna on the phone ("Belatronika — navigacija" PocS1a, PocS2, PocS2b, PocS3*; REDESIGN_PLAN.md package 2), for a
// player and for a guest (who always has status 1). homeState (_lib/ui/homeStatus.ts) picks the status:
// 1 · signed up for nothing: Bela blok, Lige i turniri and Sljedeća natjecanja
// 2 · signed up: a blue card per competition, swiped sideways, nearest first, then Sljedeća natjecanja
// 3 · a competition of the player's is being played: its blue box (the table, Pauza, Sljedeći stol, Tu smo…)
// Under it the player's bottom bar. The computer keeps DesktopHome and a guest's GuestHome. An admin sees this after
// "Prikaz igrača", with Admin in the header (PlayerHeader). No sponsors on the phone any more (answer 3).
export default function PhoneHome() {
  const signedIn = useAuthStore((s) => s.user != null);
  const {schedule, error: scheduleError, reload: reloadSchedule} = useMySchedule();
  // the calendar day for tournaments, the league night (until 08:00, DECISIONS 104) for leagues
  const today = leagueDateString();
  const night = schedule?.today ?? leagueNightString();
  const {tournaments, error: tournamentsError, reload: reloadTournaments, refresh: refreshTournaments} = useTournaments();
  const leagueTable = useOpenTable("league");
  const tournamentTable = useOpenTable("tournament");

  const state = homeState<MyLeague, TournamentCard>({
    signedIn,
    today,
    night,
    leagues: schedule?.leagues ?? [],
    tournaments: tournaments ?? [],
    openTable: leagueTable.table ? "league" : tournamentTable.table ? "tournament" : null,
  });
  // while one of the player's competitions is today (or played), everything Početna reads comes in again every 30 s:
  // the tournaments, the leagues' evenings and the player's tables (#85), so a published Kolo turns it to status 3 and
  // brings its table up; on other days nothing is read again
  useEvery(signedIn && readsEvery30s(state, today, night) ? 30_000 : undefined, () => {
    refreshTournaments();
    reloadSchedule();
    leagueTable.reload();
    tournamentTable.reload();
  });
  // the guest has nothing to wait for; a player waits for both lists before choosing a status, so it doesn't jump
  const loading = signedIn && ((!schedule && !scheduleError) || (!tournaments && !tournamentsError) || leagueTable.loading || tournamentTable.loading);

  return (
    <Screen gap={12}>
      <PlayerHeader />
      {loading ? (
        <Box sx={{flex: "none", borderRadius: "24px", viewTransitionName: "table"}}>
          <NextNightPlaceholder />
        </Box>
      ) : state.status === 3 && state.live ? (
        state.live.kind === "league" ? (
          <>
            <LeagueLive league={state.live.league} night={state.live.night} openTable={leagueTable.table} onChanged={reloadSchedule} />
            <LeagueLivePanel league={state.live.league} night={state.live.night} openTable={leagueTable.table} />
          </>
        ) : (
          <>
            <TournamentLive t={state.live.tournament} openTable={tournamentTable.table} onChanged={reloadTournaments} />
            <TournamentLivePanel id={state.live.tournament.id} openTable={tournamentTable.table} />
          </>
        )
      ) : state.status === 2 ? (
        <Cards items={state.cards} today={night} onLeagueChanged={reloadSchedule} onTournamentChanged={reloadTournaments} />
      ) : (
        <Welcome />
      )}
      {(scheduleError || tournamentsError) && !loading && (
        <ErrorNote
          onRetry={() => {
            reloadSchedule();
            reloadTournaments();
          }}
        >
          {scheduleError ?? tournamentsError}
        </ErrorNote>
      )}
      {!loading && state.status !== 3 && <NextList tournaments={tournaments ?? []} mineLeagues={(schedule?.leagues ?? []).map((l) => l.league_id)} today={today} night={night} />}
      <InstallSheet />
      <PlayerTabBar active="pocetna" />
    </Screen>
  );
}

// ---------- status 1 ----------

// Bela blok first (PocS1a: "Igraš doma? Blok broji umjesto tebe."), then a line on the leagues and tournaments
function Welcome() {
  return (
    <>
      <Box
        component={TransitionLink}
        href="/blok"
        aria-label="Trešeta blok"
        sx={{...buttonBase, flex: "none", borderRadius: "24px", background: color.navy, color: color.white, p: "18px 20px", display: "flex", flexDirection: "column", gap: "10px", textAlign: "left", textDecoration: "none", boxShadow: shadow.hero}}
      >
        <Box component="span" sx={{fontSize: 12.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.cream}}>
          Trešeta blok
        </Box>
        <Box component="span" sx={{fontFamily: font.display, fontWeight: 800, fontSize: 26, lineHeight: 1.1}}>
          Igraš doma? Blok broji umjesto tebe.
        </Box>
        <Box component="span" sx={{fontSize: 14, lineHeight: 1.4, color: tint.white[70]}}>
          Upiši igre i zvanja. Serije s ekipama pamte se zauvijek.
        </Box>
        <Box component="span" sx={{height: 48, borderRadius: "24px", background: color.white, color: color.ink, display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", fontSize: 15, fontWeight: 700, "& svg": {fontSize: 20}}}>
          Otvori Blok
          <ChevronRightRoundedIcon aria-hidden />
        </Box>
      </Box>
      <Card component="section" aria-label="Lige i turniri" sx={{p: "16px 18px", display: "flex", alignItems: "center", gap: "14px"}}>
        <Box component="span" aria-hidden sx={{width: 48, height: 48, flex: "none", borderRadius: "14px", background: tint.green[12], color: color.green, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 24}}}>
          <EmojiEventsRoundedIcon />
        </Box>
        <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
          <Box component="strong" sx={{fontSize: 16}}>
            Lige i turniri
          </Box>
          <Box component="span" sx={{fontSize: 13, color: color.muted}}>
            Igraj za rejting na turnirima i u ligama.
          </Box>
        </Box>
      </Card>
    </>
  );
}

// ---------- status 2 ----------

// The player's competitions as blue cards, swiped sideways with the next one's edge showing and dots under them
// (PocS2); one card fills the width without dots (PocS2b)
function Cards({items, today, onLeagueChanged, onTournamentChanged}: {items: HomeItem<MyLeague, TournamentCard>[]; today: string; onLeagueChanged: () => void; onTournamentChanged: () => void}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  const many = items.length > 1;
  return (
    <Box component="section" aria-label="Tvoja natjecanja" sx={{flex: "none", display: "flex", flexDirection: "column", gap: "10px"}}>
      <Box
        ref={scroller}
        onScroll={() => {
          const el = scroller.current;
          if (!el || !el.firstElementChild) return;
          const step = (el.firstElementChild as HTMLElement).offsetWidth + 10;
          setShown(Math.min(items.length - 1, Math.round(el.scrollLeft / step)));
        }}
        sx={{
          display: "flex",
          gap: "10px",
          overflowX: many ? "auto" : "visible",
          scrollSnapType: "x mandatory",
          scrollPaddingInline: "20px",
          mx: "-20px",
          px: "20px",
          pb: "6px",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": {display: "none"},
          "& > *": {flex: "none", width: many ? "calc(100% - 24px)" : "100%", scrollSnapAlign: "start", display: "flex", flexDirection: "column"},
        }}
      >
        {items.map((item) => (
          <Box key={item.kind === "league" ? `l${item.league.league_id}` : `t${item.tournament.id}`}>
            {item.kind === "league" ? (
              <NextNightCard league={item.league} night={item.night} today={today} onArrivalChanged={onLeagueChanged} end={endOf(item.league, item.night)} />
            ) : (
              <TournamentCardWithArrival t={item.tournament} onChanged={onTournamentChanged} />
            )}
          </Box>
        ))}
      </Box>
      {many && (
        <Box aria-hidden sx={{display: "flex", justifyContent: "center", gap: "6px"}}>
          {items.map((_, i) => (
            <Box key={i} component="i" sx={{width: i === shown ? 18 : 6, height: 6, borderRadius: "3px", background: i === shown ? color.navy : tint.navy[25], transition: "width 200ms ease, background 200ms ease"}} />
          ))}
        </Box>
      )}
    </Box>
  );
}

// Kraj večeri on tonight's card once the team's table of the place's last Kolo is closed (the night is over for it)
function endOf(league: MyLeague, night: string): {kola: number; next: string | null} | null {
  const t = league.tonight;
  if (!t || t.night !== night || !t.lastTable) return null;
  const [k, n] = t.lastTable.kolo;
  if (!(t.lastKoloOut && k === n)) return null;
  return {kola: t.kola, next: league.nights.find((x) => x > night) ?? null};
}

// A tournament's card with Potvrda dolaska on its day (Tu smo, Ipak otkazujemo on the card, C2, C3)
function TournamentCardWithArrival({t, onChanged}: {t: TournamentCard; onChanged: () => void}) {
  const [busy, setBusy] = useState<ArrivalAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onAction = async (action: ArrivalAction) => {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      await arrivalAPI(t.id, action);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nije spremljeno.");
    }
    setBusy(null);
  };
  return (
    <>
      <NextTournamentCard t={t} arrival={{busy, onAction}} invite />
      {error && <ErrorNote>{error}</ErrorNote>}
    </>
  );
}

// ---------- status 3 ----------

// A league night being played: the card on top as Početna · Liga had it (LOCATIONS_PLAN.md, decisions 20–21): the
// table (Započni or Nastavi igru), Pauza, Sljedeći stol, or the night's card, with Odlazimo under it for a team that is
// here. LeagueLivePanel puts the night's standings and Kola under it (package 2b).
// league, night: what homeState chose as being played (the unit-tested rule), never picked again here; openTable:
// Početna's own read of the player's table, the one its 30 s tick reads again (#85), never a second copy
function LeagueLive({league, night, openTable, onChanged}: {league: MyLeague; night: string; openTable: OpenTable | null; onChanged: () => void}) {
  const {start, starting, error} = useStartGame({scope: "league"});
  const now = useNow();
  const today = night;
  const evening = league.tonight?.night === night ? league.tonight : null;
  const arrival = league.arrival?.night === night ? league.arrival : null;
  const here = arrival && arrival.arrival?.here && leagueArrivalPhase(arrival, now) !== "over" ? league : null;
  const card = homeCard({
    openTable: openTable != null,
    tonight: evening
      ? {
          started: arrival ? leagueArrivalPhase(arrival, now) === "started" : evening.kola > 0,
          here: arrival ? arrival.arrival?.here === true : true,
          lastTable: evening.lastTable && {kolo: evening.lastTable.kolo, bye: evening.lastTable.bye},
          lastKoloOut: evening.lastKoloOut,
        }
      : null,
    nextNight: league != null,
  });
  const placeName = league && night && league.secondPlaces[night] ? placeOfTeam(league, night)?.name ?? null : null;
  const leave = here && (
    <LeaveRow
      {...(openTable ? LEAVE_AT_TABLE : LEAVE_BETWEEN)}
      onLeave={async () => {
        await leagueArrivalAPI(here.league_id, here.team_id, "leave");
        onChanged();
      }}
    />
  );
  return (
    <>
      {openTable ? (
        <>
          <StartCard table={openTable} starting={starting} onStart={start} errorId={error ? "start-error" : undefined} />
          {leave}
        </>
      ) : league && evening?.lastTable && card === "bye" ? (
        <>
          <ByeCard kolo={evening.lastTable.kolo} place={placeName} />
          {leave}
        </>
      ) : league && evening?.lastTable && card === "next" ? (
        <>
          <NextTableCard league={league} last={evening.lastTable} />
          {leave}
        </>
      ) : league && night ? (
        <NextNightCard league={league} night={night} today={today} onArrivalChanged={onChanged} />
      ) : (
        <Box sx={{flex: "none", borderRadius: "24px", viewTransitionName: "table"}}>
          <NextNightPlaceholder />
        </Box>
      )}
      {error && (
        <Box id="start-error">
          <ErrorNote>{error}</ErrorNote>
        </Box>
      )}
    </>
  );
}

// A tournament being played: the player's table (Započni or Nastavi igru, its Kolo of the tournament's Kola) or the day's
// card between tables, with Odlazimo under it for a team that plays (PocS3bF). No Poredak i rezultati here: the
// standings and Kola are TournamentLivePanel's, under it (package 2b), as on the canvas.
function TournamentLive({t, openTable, onChanged}: {t: TournamentCard; openTable: OpenTable | null; onChanged: () => void}) {
  const game = useStartGame({scope: "tournament"});
  const atTable = openTable != null && openTable.tournamentId === t.id;
  const plays = t.me?.status === "REGISTERED" && t.me.active && !t.me.excluded;
  return (
    <>
      {atTable ? (
        <StartCard table={{...openTable, kolo: tableKolo(openTable, t.rounds)}} starting={game.starting} onStart={game.start} />
      ) : (
        <TodayCard t={t} />
      )}
      {plays && (
        <LeaveRow
          {...(atTable ? LEAVE_AT_TABLE : LEAVE_BETWEEN_TOURNAMENT)}
          onLeave={async () => {
            await arrivalAPI(t.id, "leave");
            onChanged();
          }}
        />
      )}
      {game.error && <ErrorNote>{game.error}</ErrorNote>}
    </>
  );
}


// ---------- Sljedeća natjecanja ----------

// Under the cards (answers 30, 33): tournaments with open sign-ups the player isn't in (Prijavi) and every coming night
// with its time and place of the leagues the player isn't in, nearest first, three at most. A league's row opens its standings for now: there is no
// league sign-up yet (answer 21; TEMPORARY until the league sign-up flow is designed). Sva opens Natjecanja.
function NextList({tournaments, mineLeagues, today, night}: {tournaments: TournamentCard[]; mineLeagues: number[]; today: string; night: string}) {
  const leagues = useLeagues();
  // a league whose last night is past has nothing to list
  const others = useMemo(
    () => leagues.filter((l) => !mineLeagues.includes(l.id) && !(l.lastNight && l.lastNight < night)).map((l) => ({league_id: l.id, league_name: l.name})),
    [leagues, mineLeagues, night],
  );
  const nights = useOtherNights(others.map((l) => l.league_id));
  const list = nextCompetitions({
    today,
    night,
    tournaments,
    otherLeagues: others.map((l) => ({league_id: l.league_id, nights: (nights[l.league_id] ?? []).map(nightForList)})),
  });
  if (list.length === 0) return null;
  return (
    <Box component="section" aria-labelledby="home-next" sx={{flex: "none", display: "flex", flexDirection: "column", gap: "10px", mt: "4px"}}>
      <Box sx={{display: "flex", justifyContent: "space-between", alignItems: "baseline", px: "4px"}}>
        <SectionLabel id="home-next">Sljedeća natjecanja</SectionLabel>
        <Box component={TransitionLink} href="/natjecanja" sx={{fontSize: 14, fontWeight: 600, color: color.navy}}>
          Sva
        </Box>
      </Box>
      <Card component="ul" sx={{listStyle: "none", m: 0, p: 0, overflow: "hidden"}}>
        {list.map((c) => {
          const row = rowOf(c, tournaments, others, nights);
          return row && <NextRow key={c.kind === "tournament" ? `t${c.id}` : `l${c.league_id}-${c.night}`} {...row} />;
        })}
      </Card>
    </Box>
  );
}

type NextRowProps = {href: string; date: string; name: string; sub: string; action: string | null};

function rowOf(
  c: NextCompetition,
  tournaments: TournamentCard[],
  leagues: {league_id: number; league_name: string}[],
  nights: Record<number, LeagueNightRow[]>,
): NextRowProps | null {
  if (c.kind === "tournament") {
    const t = tournaments.find((x) => x.id === c.id);
    if (!t) return null;
    const left = t.max_teams != null && !t.entries_hidden ? t.max_teams - t.teams : null;
    const sub = left != null && left > 0 ? `Turnir · još ${left} ${left % 10 === 1 && left % 100 !== 11 ? "mjesto" : "mjesta"}` : "Turnir · prijave otvorene";
    return {href: `/turniri/${t.id}`, date: t.date, name: t.name, sub, action: "Prijavi"};
  }
  const l = leagues.find((x) => x.league_id === c.league_id);
  if (!l) return null;
  const night = (nights[c.league_id] ?? []).find((n) => n.date === c.night);
  const sub = ["Liga", night?.time, night?.place?.name].filter(Boolean).join(" · ");
  return {href: `/league/${l.league_id}/standings`, date: c.night, name: l.league_name, sub, action: null};
}

function NextRow({href, date, name, sub, action}: NextRowProps) {
  const tile = dateTile(date);
  return (
    <Box component="li" sx={{"& + &": {borderTop: `1px solid ${tint.navy[10]}`}}}>
      <Box component={TransitionLink} href={href} aria-label={`${name}, ${nightLabel(date)}, ${sub}${action ? `, ${action}` : ""}`} sx={{...buttonBase, display: "flex", alignItems: "center", gap: "12px", p: "12px 16px", textAlign: "left", textDecoration: "none", color: color.ink}}>
        <Box component="span" aria-hidden sx={{width: 40, height: 40, flex: "none", borderRadius: "12px", background: color.paper, color: color.navy, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 1}}>
          <Box component="strong" sx={{fontSize: 15}}>
            {tile?.day}
          </Box>
          <Box component="span" sx={{fontSize: 10, fontWeight: 700, textTransform: "uppercase"}}>
            {tile?.month}
          </Box>
        </Box>
        <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
          <Box component="strong" sx={{fontSize: 16, ...ellipsis}}>
            {name}
          </Box>
          <Box component="span" sx={{fontSize: 13, color: color.muted, ...ellipsis}}>
            {sub}
          </Box>
        </Box>
        {action ? (
          <Box component="span" sx={{fontSize: 14, fontWeight: 700, color: color.navy}}>
            {action}
          </Box>
        ) : (
          <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 22, color: color.faint}} />
        )}
      </Box>
    </Box>
  );
}

// the nights of the leagues the player isn't in, read once per league for the list
function useOtherNights(ids: number[]): Record<number, LeagueNightRow[]> {
  const key = ids.join(",");
  const [nights, setNights] = useState<Record<number, LeagueNightRow[]>>({});
  useEffect(() => {
    let cancelled = false;
    for (const id of key ? key.split(",").map(Number) : []) {
      getLeagueNightsAPI(id)
        .then((rows) => !cancelled && setNights((n) => ({...n, [id]: rows})))
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
  }, [key]);
  return nights;
}
