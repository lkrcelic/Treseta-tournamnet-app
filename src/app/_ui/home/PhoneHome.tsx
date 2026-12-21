"use client";

import {getLeagueNightsAPI} from "@/app/_fetchers/league/nights";
import {useLeagueList} from "@/app/_hooks/useLeagues";
import useMySchedule from "@/app/_hooks/useMySchedule";
import useOpenTable from "@/app/_hooks/useOpenTable";
import useEvery from "@/app/_hooks/useEvery";
import {useTournamentResults, useTournaments} from "@/app/_hooks/useTournaments";
import type {MyLeague} from "@/app/_interfaces/burza";
import type {LeagueNightRow} from "@/app/_interfaces/league";
import type {TournamentCard} from "@/app/_interfaces/tournament";
import {leagueDateString, leagueNightString} from "@/app/_lib/dates";
import {dateTile, nightLabel} from "@/app/_lib/nights";
import {homeState, nextCompetitions, nextListSettled, nightForList, readsEvery30s, type HomeItem, type NextCompetition} from "@/app/_lib/ui/homeStatus";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {QuietCard} from "@/app/_ui/home/TonightCards";
import useAuthStore from "@/app/_store/authStore";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {LeagueBlueCard, TournamentBlueCard} from "@/app/_ui/home/BlueCard";
import {NextNightPlaceholder} from "@/app/_ui/home/HomeCards";
import {LeagueLivePanel, TournamentLivePanel} from "@/app/_ui/home/LivePanels";
import InstallSheet from "@/app/_ui/install/InstallSheet";
import {PlayerHeader} from "@/app/_ui/shell/PlayerHeader";
import {PlayerTabBar} from "@/app/_ui/shell/PlayerTabBar";
import useLiveNowStore from "@/app/_store/liveNowStore";
import {buttonBase, Card, ellipsis, ErrorNote, Screen, SectionLabel} from "@/app/_ui/sp";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import {Box} from "@mui/material";
import React, {useEffect, useMemo, useRef, useState} from "react";

// Početna on the phone ("Belatronika — navigacija" PocS1a, PocS2, PocS2b, PocS3*; REDESIGN_PLAN.md package 2), for a
// player and for a guest (who always has status 1). homeState (_lib/ui/homeStatus.ts) picks the status:
// 1 · signed up for nothing: Bela blok, Natjecanja and Sljedeća natjecanja
// 2 · signed up: a blue card per competition, swiped sideways, nearest first, then Sljedeća natjecanja
// 3 · a competition of the player's is being played: its blue box (Započni igru, Sljedeći stol, Ovo kolo pauzirate…)
// and its standings and Kola under it
// The blue card is one component for a league and a tournament (BlueCard.tsx, Claude Design 01 A, DECISIONS 117).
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
  // the tournament being played: its Poredak i rezultati, read once for the blue box on top (the table just played,
  // Sljedeći stol) and the standings and Kola under it
  const liveTournament = state.status === 3 && state.live?.kind === "tournament" ? state.live.tournament : null;
  // the Natjecanja tab's red dot while the player's competition is played (status 3), once the reads are in
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const setLiveNow = useLiveNowStore((s) => s.set);
  const known = schedule != null && tournaments != null;
  useEffect(() => {
    if (userId != null && known) setLiveNow(userId, state.status === 3);
  }, [userId, known, state.status, setLiveNow]);
  const results = useTournamentResults(liveTournament?.id ?? null);
  // while one of the player's competitions is today (or played), everything Početna reads comes in again every 30 s:
  // the tournaments, the leagues' evenings, the player's tables (#85) and the tournament's results, so a published
  // Kolo turns it to status 3 and brings its table up; on other days nothing is read again
  useEvery(signedIn && readsEvery30s(state, today, night) ? 30_000 : undefined, () => {
    refreshTournaments();
    reloadSchedule();
    leagueTable.reload();
    tournamentTable.reload();
    if (liveTournament) results.refresh();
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
        // the blue box on top (homeState chose what is played; the card's state is the blue card's own pick), and the
        // standings and Kola under it (package 2b)
        state.live.kind === "league" ? (
          <>
            <LeagueBlueCard league={state.live.league} night={state.live.night} today={state.live.night} openTable={leagueTable.table} onChanged={reloadSchedule} />
            <LeagueLivePanel league={state.live.league} night={state.live.night} openTable={leagueTable.table} />
          </>
        ) : (
          <>
            <TournamentBlueCard t={state.live.tournament} today={today} openTable={tournamentTable.table} results={results.results?.id === state.live.tournament.id ? results.results : null} live onChanged={reloadTournaments} />
            <TournamentLivePanel results={results} openTable={tournamentTable.table} />
          </>
        )
      ) : state.status === 2 ? (
        <Cards items={state.cards} today={today} night={night} onLeagueChanged={reloadSchedule} onTournamentChanged={reloadTournaments} />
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

// Bela blok first (PocS1a: "Igraš doma? Blok broji umjesto tebe."), then Natjecanja: the leagues and tournaments, a
// link to the Natjecanja tab (the user, 30.11.: "da piše Natjecanja … i da vodi na natjecanja")
function Welcome() {
  return (
    <>
      <Box
        component={TransitionLink}
        href="/blok"
        aria-label="Trešeta blok"
        sx={{...buttonBase, flex: "none", borderRadius: "24px", background: color.navy, color: color.white, p: "18px 20px", display: "flex", flexDirection: "column", gap: "10px", textAlign: "left", textDecoration: "none", boxShadow: shadow.hero}}
      >
        <Box component="span" sx={{fontSize: 12, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.cream}}>
          Trešeta blok
        </Box>
        <Box component="span" sx={{fontFamily: font.display, fontWeight: 800, fontSize: 26, lineHeight: 1.1}}>
          Igraš doma? Blok broji umjesto tebe.
        </Box>
        <Box component="span" sx={{fontSize: 14, lineHeight: 1.4, color: tint.white[70]}}>
          Upiši igre i zvanja. Serije s ekipama pamte se zauvijek.
        </Box>
        {/* as the blue cards' box buttons (46 px, radius 14, navy; canvas Plave kartice O01) */}
        <Box component="span" sx={{height: 46, borderRadius: "14px", background: color.white, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: 15, fontWeight: 700, "& svg": {fontSize: 20}}}>
          Otvori Blok
          <ChevronRightRoundedIcon aria-hidden />
        </Box>
      </Box>
      <Card component={TransitionLink} href="/natjecanja" sx={{p: "16px 18px", display: "flex", alignItems: "center", gap: "14px", color: color.ink, textDecoration: "none"}}>
        <Box component="span" aria-hidden sx={{width: 48, height: 48, flex: "none", borderRadius: "14px", background: tint.green[12], color: color.green, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 24}}}>
          <EmojiEventsRoundedIcon />
        </Box>
        <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
          <Box component="strong" sx={{fontSize: 16}}>
            Natjecanja
          </Box>
          <Box component="span" sx={{fontSize: 13, color: color.muted}}>
            Igraj za rejting na turnirima i u ligama.
          </Box>
        </Box>
        <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 22, color: color.faint}} />
      </Card>
    </>
  );
}

// ---------- status 2 ----------

// The player's competitions as blue cards, swiped sideways with the next one's edge showing and dots under them
// (PocS2); one card fills the width without dots (PocS2b). A card of the table's shape (Krećemo uskoro) has Odlazimo
// under it, in the same slide. today: the calendar day (tournaments); night: the league night (until 08:00)
function Cards({items, today, night, onLeagueChanged, onTournamentChanged}: {items: HomeItem<MyLeague, TournamentCard>[]; today: string; night: string; onLeagueChanged: () => void; onTournamentChanged: () => void}) {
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
          // a row that scrolls sideways clips what sticks out below it too: the cards' shadow (14 px down, 30 px blur)
          // was cut 6 px under them into a grey band with a hard edge (the user, 8.12.: "maglica iza" with two cards).
          // The padding holds the whole shadow, so it fades out as under a single card, and the margin gives the room
          // back (6 px stay)
          pb: "44px",
          mb: "-38px",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": {display: "none"},
          "& > *": {flex: "none", width: many ? "calc(100% - 24px)" : "100%", scrollSnapAlign: "start", display: "flex", flexDirection: "column", gap: "10px"},
        }}
      >
        {items.map((item) => (
          <Box key={item.kind === "league" ? `l${item.league.league_id}` : `t${item.tournament.id}`}>
            {item.kind === "league" ? (
              <LeagueBlueCard league={item.league} night={item.night} today={night} openTable={null} onChanged={onLeagueChanged} />
            ) : (
              <TournamentBlueCard t={item.tournament} today={today} openTable={null} onChanged={onTournamentChanged} />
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

// ---------- Sljedeća natjecanja ----------

// Under the cards (answers 30, 33): tournaments with open sign-ups the player isn't in (Prijavi) and every coming night
// with its time (its place too, if it has one; DECISIONS 223) of the leagues the player isn't in, nearest first, three at most. A league's row opens its standings for now: there is no
// league sign-up yet (answer 21; TEMPORARY until the league sign-up flow is designed). Sva opens Natjecanja. With
// nothing to list the section stays, its title and Sva over a QuietCard "Nema nadolazećih natjecanja" (the user, 21.12.),
// that card once the leagues and their nights have been read, so it doesn't show before the rows come in.
function NextList({tournaments, mineLeagues, today, night}: {tournaments: TournamentCard[]; mineLeagues: number[]; today: string; night: string}) {
  const {leagues: leagueList, error: leaguesError} = useLeagueList();
  // a league whose last night is past has nothing to list
  const others = useMemo(
    () => (leagueList ?? []).filter((l) => !mineLeagues.includes(l.id) && !(l.lastNight && l.lastNight < night)).map((l) => ({league_id: l.id, league_name: l.name})),
    [leagueList, mineLeagues, night],
  );
  const nights = useOtherNights(others.map((l) => l.league_id));
  const list = nextCompetitions({
    today,
    night,
    tournaments,
    otherLeagues: others.map((l) => ({league_id: l.league_id, nights: (nights[l.league_id] ?? []).map(nightForList)})),
  });
  const settled = nextListSettled(leagueList != null || leaguesError, others.map((l) => l.league_id), nights);
  if (list.length === 0 && !settled) return null;
  return (
    <Box component="section" aria-labelledby="home-next" sx={{flex: "none", display: "flex", flexDirection: "column", gap: "10px", mt: "4px"}}>
      <Box sx={{display: "flex", justifyContent: "space-between", alignItems: "baseline", px: "4px"}}>
        <SectionLabel id="home-next">Sljedeća natjecanja</SectionLabel>
        <Box component={TransitionLink} href="/natjecanja" sx={{fontSize: 14, fontWeight: 600, color: color.navy}}>
          Sva
        </Box>
      </Box>
      {list.length === 0 ? (
        <QuietCard icon={<EmojiEventsRoundedIcon />} title="Nema nadolazećih natjecanja" text="Ni jednog na koje nisi prijavljen." />
      ) : (
        <Card component="ul" sx={{listStyle: "none", m: 0, p: 0, overflow: "hidden"}}>
          {list.map((c) => {
            const row = rowOf(c, tournaments, others, nights);
            return row && <NextRow key={c.kind === "tournament" ? `t${c.id}` : `l${c.league_id}-${c.night}`} {...row} />;
          })}
        </Card>
      )}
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
        // a league whose nights didn't load lists none (and the list counts it as read)
        .catch(() => !cancelled && setNights((n) => ({...n, [id]: []})));
    }
    return () => {
      cancelled = true;
    };
  }, [key]);
  return nights;
}
