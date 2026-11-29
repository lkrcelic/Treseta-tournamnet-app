"use client";

import {getLeagueNightsAPI} from "@/app/_fetchers/league/nights";
import useEvery from "@/app/_hooks/useEvery";
import {useLeagueList} from "@/app/_hooks/useLeagues";
import useMySchedule from "@/app/_hooks/useMySchedule";
import useOpenTable from "@/app/_hooks/useOpenTable";
import {useTournaments} from "@/app/_hooks/useTournaments";
import type {LeagueNightRow} from "@/app/_interfaces/league";
import {leagueDateString, leagueNightString} from "@/app/_lib/dates";
import {dateTile, nightLabel} from "@/app/_lib/nights";
import {chipLabel, NAT_TABS, natjecanjaGroups, natjecanjaRows, nightPlace, type NatChip, type NatLeague, type NatRow, type NatTab} from "@/app/_lib/ui/natjecanja";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import useAuthStore from "@/app/_store/authStore";
import {color, font, tint} from "@/app/_styles/tokens";
import {buttonBase, Card, EmptyState, ErrorNote, LoadingRows, PillTabs, tabPanelProps} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import LeaderboardOutlinedIcon from "@mui/icons-material/LeaderboardOutlined";
import MilitaryTechOutlinedIcon from "@mui/icons-material/MilitaryTechOutlined";
import PersonOutlineRoundedIcon from "@mui/icons-material/PersonOutlineRounded";
import PlaylistAddRoundedIcon from "@mui/icons-material/PlaylistAddRounded";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import {Box} from "@mui/material";
import {usePathname, useRouter, useSearchParams} from "next/navigation";
import React, {useCallback, useEffect, useMemo, useState} from "react";

// Natjecanja on the phone (REDESIGN_PLAN.md package 3, "Belatronika — navigacija" N1IkoneC3, N1Uzivo, N1Zavrseno):
// Tvoje · Sljedeće · Uživo · Završeno over one list of tournaments and league nights by month. The rules are
// natjecanjaRows (_lib/ui/natjecanja.ts); this reads the data and draws them. The tab is in the address (?prikaz=),
// so Natrag from a row comes back to it. Uživo has the red dot while something is played, and reads again every 30 s.
export default function NatjecanjaList() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const asked = params.get("prikaz");
  const tab: NatTab = NAT_TABS.some((t) => t.key === asked) ? (asked as NatTab) : "sljedece";
  const signedIn = useAuthStore((s) => s.user != null);

  const {tournaments, error: tournamentsError, reload, refresh} = useTournaments();
  const {schedule, error: scheduleError, reload: reloadSchedule} = useMySchedule();
  const {leagues: leagueRead, error: leaguesError} = useLeagueList();
  const leagueList = useMemo(() => leagueRead ?? [], [leagueRead]);
  const {nights, failed: nightsFailed, reload: reloadNights} = useLeagueNights(leagueList.map((l) => l.id));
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
          nights: (nights[l.id] ?? []).map((n) => ({date: n.date, time: n.time, place: nightPlace(n, mine), rounds: n.rounds})),
        };
      }),
    [leagueList, nights, schedule]
  );

  const input = {today, night, tournaments: tournaments ?? [], leagues, leagueTable: leagueTable.table, tournamentTable: tournamentTable.table};
  const live = natjecanjaRows({...input, tab: "uzivo"});
  const rows = tab === "uzivo" ? live : natjecanjaRows({...input, tab});
  const groups = natjecanjaGroups(rows, tab, night);
  // Uživo reads again every 30 s: the tables move on, a tournament's or a league's Kolo comes out
  useEvery(tab === "uzivo" ? 30_000 : undefined, () => {
    refresh();
    reloadNights();
    reloadSchedule();
    leagueTable.reload();
    tournamentTable.reload();
  });

  // everything the list is made of: the tournaments, every league's nights, and a player's own leagues (Igraš, Stol)
  const nightsIn = leagueList.every((l) => nights[l.id] !== undefined || nightsFailed.includes(l.id));
  const loading = (!tournaments && !tournamentsError) || (!leagueRead && !leaguesError) || !nightsIn || (signedIn && !schedule && !scheduleError);
  const pick = (k: NatTab) => router.replace(k === "sljedece" ? path : `${path}?prikaz=${k}`, {scroll: false});

  return (
    <>
      <PillTabs<NatTab> items={NAT_TABS.map((t) => ({...t, live: t.key === "uzivo" && live.length > 0}))} value={tab} onChange={pick} label="Prikaz natjecanja" idPrefix="natjecanja" size="list" />
      <Box {...tabPanelProps("natjecanja", tab)} sx={{display: "flex", flexDirection: "column", gap: "12px"}}>
        {tournamentsError && <ErrorNote onRetry={reload}>{tournamentsError}</ErrorNote>}
        {(nightsFailed.length > 0 || leaguesError) && <ErrorNote onRetry={reloadNights}>Večeri lige se nisu učitale.</ErrorNote>}
        {scheduleError && <ErrorNote onRetry={reloadSchedule}>{scheduleError}</ErrorNote>}
        {loading ? (
          <Card>
            <LoadingRows rows={5} />
          </Card>
        ) : groups.length === 0 ? (
          <Card>
            <Empty tab={tab} signedIn={signedIn} />
          </Card>
        ) : (
          <Card sx={{p: 0, overflow: "hidden", borderRadius: "20px"}}>
            {groups.map((g, i) => (
              <Box component="section" key={g.key} aria-label={g.label}>
                <Box
                  component="h2"
                  sx={{m: 0, p: "10px 16px 6px", fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted, background: color.paper2, borderTop: i ? `1px solid ${tint.navy[8]}` : "none"}}
                >
                  {g.label}
                </Box>
                <Box component="ul" sx={{listStyle: "none", m: 0, p: 0}}>
                  {g.rows.map((r) => (
                    <Row key={r.key} r={r} />
                  ))}
                </Box>
              </Box>
            ))}
          </Card>
        )}
      </Box>
    </>
  );
}

// what an empty tab says
function Empty({tab, signedIn}: {tab: NatTab; signedIn: boolean}) {
  if (tab === "tvoje" && !signedIn) {
    return (
      <EmptyState>
        <Box component={TransitionLink} href="/login?next=%2Fnatjecanja%3Fprikaz%3Dtvoje" sx={{color: color.navy, fontWeight: 700}}>
          Prijavi se
        </Box>{" "}
        da vidiš natjecanja u kojima igraš.
      </EmptyState>
    );
  }
  const text = {
    tvoje: "Nisi prijavljen ni na jedno natjecanje koje dolazi.",
    sljedece: "Nema natjecanja na rasporedu.",
    uzivo: "Trenutno se ništa ne igra.",
    zavrseno: "Još nema završenih natjecanja.",
  }[tab];
  return <EmptyState>{text}</EmptyState>;
}

// One row (N1*): the date tile (cream for a tournament, green for a league; a red corner while played), the name, the
// line under it, the state and the chevron. It opens the tournament, or the league (its standings for now).
function Row({r}: {r: NatRow}) {
  const tile = dateTile(r.date);
  const chip = r.chip ? chipLabel(r.chip) : null;
  const league = r.kind === "league";
  return (
    <Box component="li" sx={{borderTop: `1px solid ${tint.navy[8]}`}}>
      <Box
        component={TransitionLink}
        href={r.href}
        aria-label={[`${r.name}, ${nightLabel(r.date)}`, r.sub, chip?.aria].filter(Boolean).join(", ")}
        sx={{...buttonBase, display: "flex", alignItems: "center", gap: "12px", p: "12px 16px", textAlign: "left", textDecoration: "none", color: color.ink, "&:active": {background: tint.navy[4]}}}
      >
        <Box
          component="span"
          aria-hidden
          sx={{
            position: "relative",
            width: 42,
            height: 46,
            flex: "none",
            borderRadius: "12px",
            background: league ? tint.green[14] : color.cream,
            color: league ? color.green : color.navy,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            lineHeight: 1,
          }}
        >
          <Box component="strong" sx={{fontFamily: font.display, fontSize: 18, fontWeight: 800}}>
            {tile?.day}
          </Box>
          <Box component="span" sx={{fontSize: 10, fontWeight: 700, letterSpacing: ".06em", mt: "3px"}}>
            {tile?.month}
          </Box>
          {r.live && <Box component="span" sx={{position: "absolute", top: -3, right: -3, width: 12, height: 12, borderRadius: "6px", background: color.red, border: `2px solid ${color.white}`}} />}
        </Box>
        <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
          <Box component="strong" sx={{fontSize: 16, fontWeight: 700}}>
            {r.name}
          </Box>
          {r.sub && (
            <Box component="span" sx={{fontSize: 13, color: color.muted}}>
              {r.sub}
            </Box>
          )}
        </Box>
        {r.chip && chip && <Chip chip={r.chip} text={chip.text} />}
        <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 22, color: color.faint, flex: "none"}} />
      </Box>
    </Box>
  );
}

// the state on the right, outlined with a white middle in its colour (N1IkoneC3)
function Chip({chip, text}: {chip: NatChip; text: string}) {
  const look: {fg: string; line: string; icon: React.ReactNode} = (() => {
    switch (chip.kind) {
      case "igras":
      case "stol":
        return {fg: color.navy, line: color.navy, icon: <PersonOutlineRoundedIcon />};
      case "prijavi":
        return {fg: color.green, line: color.green, icon: <AddRoundedIcon />};
      case "cekanje":
        return {fg: color.ochre, line: color.ochreLine, icon: <PlaylistAddRoundedIcon />};
      case "zatvoreno":
        return {fg: color.muted, line: color.hairline, icon: <LockOutlinedIcon />};
      case "prati":
        return {fg: color.red, line: color.red, icon: <Box component="span" sx={{width: 8, height: 8, borderRadius: "4px", background: color.red, mx: "2px"}} />};
      case "mjesto":
        return chip.place === 1
          ? {fg: color.ochre, line: color.ochreLine, icon: <MilitaryTechOutlinedIcon />}
          : {fg: color.navy, line: color.navy, icon: <MilitaryTechOutlinedIcon />};
      case "rezultati":
        return {fg: color.muted, line: color.hairline, icon: <LeaderboardOutlinedIcon />};
      case "otkazano":
        return {fg: color.red, line: color.red, icon: <BlockRoundedIcon />};
    }
  })();
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        height: 26,
        p: "0 9px 0 7px",
        borderRadius: "13px",
        display: "flex",
        alignItems: "center",
        gap: "4px",
        fontSize: 12,
        fontWeight: 700,
        whiteSpace: "nowrap",
        flex: "none",
        mr: "-6px",
        background: color.white,
        color: look.fg,
        boxShadow: `inset 0 0 0 1.5px ${look.line}`,
        "& svg": {fontSize: 16},
      }}
    >
      {look.icon}
      {text}
    </Box>
  );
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
