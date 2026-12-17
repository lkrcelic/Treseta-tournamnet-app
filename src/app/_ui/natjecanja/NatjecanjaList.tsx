"use client";

import useEvery from "@/app/_hooks/useEvery";
import {dateTile, nightLabel} from "@/app/_lib/nights";
import {ONE_LINE_STEPS, ROW_NAME_STEPS} from "@/app/_lib/ui/fitText";
import {chipLabel, NAT_TABS, natjecanjaGroups, natjecanjaRows, placeMedal, type NatChip, type NatGroup, type NatRow, type NatTab} from "@/app/_lib/ui/natjecanja";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {color, font, tint} from "@/app/_styles/tokens";
import {buttonBase, Card, EmptyState, ErrorNote, FitText, LoadingRows, PillTabs, tabPanelProps} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import LeaderboardOutlinedIcon from "@mui/icons-material/LeaderboardOutlined";
import MilitaryTechOutlinedIcon from "@mui/icons-material/MilitaryTechOutlined";
import PersonOutlineRoundedIcon from "@mui/icons-material/PersonOutlineRounded";
import PlaylistAddRoundedIcon from "@mui/icons-material/PlaylistAddRounded";
import TableRestaurantRoundedIcon from "@mui/icons-material/TableRestaurantRounded";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import {Box} from "@mui/material";
import {usePathname, useRouter, useSearchParams} from "next/navigation";
import React from "react";
import useNatjecanjaData from "./useNatjecanjaData";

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
  // Završeno also reads the player's place on each past league night they played
  const {input, loading, signedIn, errors, reload} = useNatjecanjaData({places: tab === "zavrseno"});

  const live = natjecanjaRows({...input, tab: "uzivo"});
  const rows = tab === "uzivo" ? live : natjecanjaRows({...input, tab});
  const groups = natjecanjaGroups(rows, tab, input.night);
  // Uživo reads everything again every 30 s: the tables move on, a tournament's or a league's Kolo comes out
  useEvery(tab === "uzivo" ? 30_000 : undefined, reload);

  const pick = (k: NatTab) => router.replace(k === "sljedece" ? path : `${path}?prikaz=${k}`, {scroll: false});

  return (
    <>
      <PillTabs<NatTab> items={NAT_TABS.map((t) => ({...t, live: t.key === "uzivo" && live.length > 0}))} value={tab} onChange={pick} label="Prikaz natjecanja" idPrefix="natjecanja" size="list" />
      <Box {...tabPanelProps("natjecanja", tab)} sx={{display: "flex", flexDirection: "column", gap: "12px"}}>
        {Object.entries(errors).map(
          ([which, e]) =>
            e && (
              <ErrorNote key={which} onRetry={e.retry}>
                {e.text}
              </ErrorNote>
            )
        )}
        <NatGroupsCard groups={groups} loading={loading} empty={<NatEmpty tab={tab} signedIn={signedIn} back="/natjecanja?prikaz=tvoje" />} />
      </Box>
    </>
  );
}

// The list under the tabs (N1*): a card of month sections, each a header and its rows; loading rows while it reads, or
// what an empty tab says. Karta's place card draws its rows with it too (DECISIONS 116), so both look the same, and
// Moj profil's Moja natjecanja. heading: the months' level (h3 under a section that has its own h2).
export function NatGroupsCard({groups, loading, empty, rows = 5, heading = "h2"}: {groups: NatGroup[]; loading: boolean; empty: React.ReactNode; rows?: number; heading?: "h2" | "h3"}) {
  if (loading) {
    return (
      <Card>
        <LoadingRows rows={rows} />
      </Card>
    );
  }
  if (groups.length === 0) return <Card>{empty}</Card>;
  return (
    <Card sx={{p: 0, overflow: "hidden", borderRadius: "20px"}}>
      {groups.map((g, i) => (
        <Box component="section" key={g.key} aria-label={g.label}>
          <Box
            component={heading}
            sx={{m: 0, p: "10px 16px 6px", fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted, background: color.paper2, borderTop: i ? `1px solid ${tint.navy[8]}` : "none"}}
          >
            {g.label}
          </Box>
          <Box component="ul" sx={{listStyle: "none", m: 0, p: 0}}>
            {g.rows.map((r) => (
              <NatRowLink key={r.key} r={r} />
            ))}
          </Box>
        </Box>
      ))}
    </Card>
  );
}

// What an empty tab says. back: where Prijavi se returns to, for Tvoje without a login (Natjecanja's Tvoje, or Karta).
// here: on one place's card (Karta), where Tvoje speaks of that place only
export function NatEmpty({tab, signedIn, back, here = false}: {tab: NatTab; signedIn: boolean; back: string; here?: boolean}) {
  if (tab === "tvoje" && !signedIn) {
    return (
      <EmptyState>
        <Box component={TransitionLink} href={`/login?next=${encodeURIComponent(back)}`} sx={{color: color.navy, fontWeight: 700}}>
          Prijavi se
        </Box>{" "}
        da vidiš natjecanja u kojima igraš.
      </EmptyState>
    );
  }
  const text = {
    tvoje: here ? "Ovdje nisi prijavljen ni na jedno natjecanje koje dolazi." : "Nisi prijavljen ni na jedno natjecanje koje dolazi.",
    sljedece: "Nema natjecanja na rasporedu.",
    uzivo: "Trenutno se ništa ne igra.",
    zavrseno: "Još nema završenih natjecanja.",
  }[tab];
  return <EmptyState>{text}</EmptyState>;
}

// One row (N1*): the date tile (cream for a tournament, green for a league; a red corner while played), the name, the
// line under it, the state and the chevron. It opens the tournament, or the league (its standings for now). Karta's
// place card lists its rows with it too.
export function NatRowLink({r}: {r: NatRow}) {
  const chip = r.chip ? chipLabel(r.chip) : null;
  const league = r.kind === "league";
  return (
    <Box component="li" sx={{borderTop: `1px solid ${tint.navy[8]}`}}>
      <Box
        component={TransitionLink}
        href={r.href}
        aria-label={[`${r.name}, ${nightLabel(r.date)}`, r.tag, r.sub, chip?.aria].filter(Boolean).join(", ")}
        sx={{...buttonBase, display: "flex", alignItems: "center", gap: "12px", p: "12px 16px", textAlign: "left", textDecoration: "none", color: color.ink, "&:active": {background: tint.navy[4]}}}
      >
        <NatDateTile date={r.date} league={league} live={r.live} />
        <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
          {/* the name on one line or two at full size, then "…" (FitText, option D; the user, 17.12.); the line under it
              stays one line (option B): a bit smaller, then "…" (the user, 8.12., DECISIONS 141) */}
          {r.tag ? (
            // a pill right after the name (Top 16, DECISIONS 147): the name is only as wide as itself
            <Box component="span" sx={{display: "flex", alignItems: "center", gap: "6px", minWidth: 0}}>
              <FitText steps={ROW_NAME_STEPS} sx={{flex: "0 1 auto", fontSize: 16, fontWeight: 700}}>{r.name}</FitText>
              <Box component="span" sx={{flex: "none", height: 18, px: "6px", borderRadius: "9px", background: color.cream, fontSize: 10, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: color.ink, display: "inline-flex", alignItems: "center"}}>
                {r.tag}
              </Box>
            </Box>
          ) : (
            <FitText steps={ROW_NAME_STEPS} sx={{fontSize: 16, fontWeight: 700}}>{r.name}</FitText>
          )}
          {r.sub && (
            <FitText steps={ONE_LINE_STEPS} sx={{fontSize: 13, color: color.muted}}>
              {r.sub}
            </FitText>
          )}
        </Box>
        {r.chip && chip && <Chip chip={r.chip} text={chip.text} />}
        <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 22, color: color.faint, flex: "none"}} />
      </Box>
    </Box>
  );
}

// The date tile (canvas Natjecanja · datumska kartica i imena, C; the user, 17.12.): the weekday in a band on top (navy
// for a tournament, green for a league night), then the day and the month; a red corner while it is played. Moje partije
// heads each night with it too (DECISIONS 176).
export function NatDateTile({date, league, live = false}: {date: string; league: boolean; live?: boolean}) {
  const tile = dateTile(date);
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        position: "relative",
        width: 54,
        height: 64,
        flex: "none",
        borderRadius: "13px",
        background: league ? tint.green[14] : color.cream,
        color: league ? color.green : color.navy,
        display: "flex",
        flexDirection: "column",
        lineHeight: 1,
      }}
    >
      <Box component="span" sx={{height: 18, flex: "none", borderRadius: "13px 13px 0 0", background: league ? color.green : color.navy, color: color.white, fontSize: 10, fontWeight: 800, letterSpacing: ".08em", display: "flex", alignItems: "center", justifyContent: "center"}}>
        {tile?.weekday}
      </Box>
      <Box component="span" sx={{flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center"}}>
        <Box component="strong" sx={{fontFamily: font.display, fontSize: 18, fontWeight: 800}}>
          {tile?.day}
        </Box>
        <Box component="span" sx={{fontSize: 10, fontWeight: 700, letterSpacing: ".06em", mt: "3px"}}>
          {tile?.month}
        </Box>
      </Box>
      {/* the canvas's corner: 12 px of red inside a 2 px white rim (content-box, as drawn) */}
      {live && <Box component="span" sx={{position: "absolute", top: -3, right: -3, width: 12, height: 12, boxSizing: "content-box", borderRadius: "6px", background: color.red, border: `2px solid ${color.white}`}} />}
    </Box>
  );
}

// the state on the right, outlined with a white middle in its colour (N1IkoneC3). No words (the user, 8.12., DECISIONS 142):
// an icon alone is a 26 px circle; a place "#37", a medal with its place's number, a table with its number (chipLabel)
export function Chip({chip, text}: {chip: NatChip; text: string | null}) {
  const look: {fg: string; line: string; icon: React.ReactNode} = (() => {
    switch (chip.kind) {
      case "igras":
        return {fg: color.navy, line: color.navy, icon: <PersonOutlineRoundedIcon />};
      case "stol":
        return {fg: color.navy, line: color.navy, icon: <TableRestaurantRoundedIcon />};
      case "prijavi":
        return {fg: color.green, line: color.green, icon: <AddRoundedIcon />};
      case "cekanje":
        return {fg: color.ochre, line: color.ochreLine, icon: <PlaylistAddRoundedIcon />};
      case "zatvoreno":
        return {fg: color.muted, line: color.hairline, icon: <LockOutlinedIcon />};
      case "prati":
        return {fg: color.red, line: color.red, icon: <Box component="span" sx={{width: 8, height: 8, borderRadius: "4px", background: color.red, mx: "2px"}} />};
      case "mjesto": {
        // a medal for the first three places, the medal, its outline and the number all in its colour (gold, silver,
        // bronze; the user, 8.12.: "I want the border to be colour of the medal also", "broj isto u boji mjesta"); none
        // from the fourth on
        const medal = placeMedal(chip.place);
        if (medal == null) return {fg: color.navy, line: color.navy, icon: null};
        return {fg: color.medal[medal], line: color.medal[medal], icon: <MilitaryTechOutlinedIcon />};
      }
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
        p: text == null ? 0 : look.icon ? "0 9px 0 7px" : "0 10px",
        ...(text == null && {width: 26, justifyContent: "center"}),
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
