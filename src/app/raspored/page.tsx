"use client";

import {Slot} from "@/app/_lib/locations";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useLeagueNights from "@/app/_hooks/useLeagueNights";
import useLeagues, {useSelectedLeagueId} from "@/app/_hooks/useLeagues";
import useMySchedule from "@/app/_hooks/useMySchedule";
import useNavStack from "@/app/_hooks/useNavStack";
import {leagueNightString} from "@/app/_lib/dates";
import {askableNights} from "@/app/_lib/burzaStatus";
import {
  gatheringLabel,
  isSafeUrl,
  nextNightIndex,
  NightLocation,
  nightLabel,
  nightsCountLabel,
  nightsLeftLabel,
  nightTimeLabel,
  RASPORED_PILL,
  rasporedPill,
  RasporedPill,
} from "@/app/_lib/nights";
import {TransitionLink, useTransitionRouter} from "@/app/_lib/viewTransitions";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {GatheringLine, mapLinkProps, MapButton} from "@/app/_ui/gathering/Gathering";
import {buttonBase, Card, CenteredSpinner, DesktopShell, ellipsis, EmptyState, ErrorNote, InitialsAvatar, PillTabs, Screen, Segmented, tabPanelProps, tabular, ActionBar, PageBar} from "@/app/_ui/sp";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import PersonSearchRoundedIcon from "@mui/icons-material/PersonSearchRounded";
import PlaceRoundedIcon from "@mui/icons-material/PlaceRounded";
import {Box} from "@mui/material";
import {useSearchParams} from "next/navigation";
import React, {useMemo} from "react";

// Raspored (Claude Design "Raspored lige"): the nights of the leagues the player plays in, the next one highlighted.
// A player without a team sees the league picked in the league menus. ?league= opens a league's tab.

type Shown = {
  leagueId: number;
  leagueName: string;
  team: string | null;
  players: {id: number; name: string; username: string; me: boolean; photo_url?: string | null}[];
  nights: string[];
  played: Set<string>;
  // when each night starts, "HH:MM" (a night without a time isn't in it)
  times: Record<string, string>;
  // when each night starts gathering (Okupljanje), the same way
  gatherings: Record<string, string>;
  // where each night gathers (a night without a place isn't in it)
  places: Record<string, NightLocation>;
  // a two-place night's second place, and the team's place there (1 or 2; not in it before Podjela). A viewer without
  // a team sees no place on a two-place night (LOCATIONS_PLAN.md, decision 19).
  secondPlaces: Record<string, NightLocation>;
  slots: Record<string, Slot>;
  // the nights with their own time or place (marked with "!")
  own: Set<string>;
  // the night Nađi zamjenu asks for: the team's next night, the one after once tonight is played out (#75); null: none
  askNight: string | null;
};

// A league tab's name: up to two lines, centred, then "…" (the whole name is its title)
const TAB_LABEL_SX = {
  display: "-webkit-box",
  WebkitBoxOrient: "vertical",
  WebkitLineClamp: 2,
  overflow: "hidden",
  overflowWrap: "break-word",
  textAlign: "center",
  lineHeight: 1.2,
} as const;

// The pill colours: the next night navy, the season's last one cream, past nights plain
const PILL: Record<RasporedPill, {bg: string; ink: string}> = {
  played: {bg: "transparent", ink: color.muted},
  notPlayed: {bg: "transparent", ink: color.muted},
  tonight: {bg: color.navy, ink: color.white},
  next: {bg: color.navy, ink: color.white},
  last: {bg: color.cream, ink: color.navy},
};

export default function RasporedPage() {
  const router = useTransitionRouter();
  const nav = useNavStack("Raspored", "/");
  const isDesktop = useIsDesktop();
  const params = useSearchParams();
  // the night being played (until 08:00 still last evening's), so tonight's pill is Večeras and not Odigrano (#19)
  const today = leagueNightString();
  const {schedule, error, reload} = useMySchedule();
  const leagues = useLeagues();
  const selected = useSelectedLeagueId();

  // one tab per league of the player's teams
  const mine = useMemo(
    () =>
      (schedule?.leagues ?? []).filter((l, i, all) => all.findIndex((o) => o.league_id === l.league_id) === i),
    [schedule]
  );
  const wanted = Number(params.get("league")) || null;
  const current = mine.find((l) => l.league_id === wanted) ?? mine[0] ?? null;
  // without a team: the picked league (or the one asked for)
  const otherId = schedule && !current ? wanted ?? selected ?? null : null;
  const other = useLeagueNights(otherId);

  let shown: Shown | null = null;
  if (current) {
    shown = {
      leagueId: current.league_id,
      leagueName: current.league_name,
      team: current.team_name,
      players: current.players,
      nights: current.nights,
      played: new Set(current.played),
      times: current.times,
      gatherings: current.gatherings ?? {},
      places: current.places ?? {},
      secondPlaces: current.secondPlaces ?? {},
      slots: current.slots ?? {},
      own: new Set(current.ownPlace ?? []),
      askNight: current.active ? askableNights(current.nights, today, current.tonightPlayedOut === true)[0] ?? null : null,
    };
  } else if (otherId != null && other.nights) {
    shown = {
      leagueId: otherId,
      leagueName: leagues.find((l) => l.id === otherId)?.name ?? "Liga",
      team: null,
      players: [],
      nights: other.nights.map((n) => n.date),
      played: new Set(other.nights.filter((n) => n.played).map((n) => n.date)),
      times: Object.fromEntries(other.nights.flatMap((n) => (n.time ? [[n.date, n.time]] : []))),
      gatherings: Object.fromEntries(other.nights.flatMap((n) => (n.gathering ? [[n.date, n.gathering]] : []))),
      // a two-place night shows no place to a viewer without a team there
      places: Object.fromEntries(other.nights.flatMap((n) => (n.place && !n.second_location ? [[n.date, n.place]] : []))),
      secondPlaces: {},
      slots: {},
      own: new Set(other.nights.filter((n) => n.start_time || n.gathering_time || n.location).map((n) => n.date)),
      askNight: null,
    };
  }

  const pick = (id: number) => router.router.replace(`/raspored?league=${id}`, {scroll: false});
  // League names often differ only at their end ("… Proljeće 25/26", "… Jesen 25/26"), so they are never cut short.
  // On the phone the leagues are pills in one row that scrolls sideways, like the rounds on Dnevni poredak; on the
  // desktop the strip is as wide as its names (wrapping onto a second line) and gives way to the title.
  const tabs =
    mine.length > 1 && !isDesktop ? (
      <PillTabs<number>
        items={mine.map((l) => ({key: l.league_id, label: l.league_name}))}
        value={current!.league_id}
        onChange={pick}
        label="Liga"
        idPrefix="raspored"
      />
    ) : mine.length > 1 ? (
      <Segmented<number>
        items={mine.map((l) => ({
          key: l.league_id,
          label: (
            <Box component="span" title={l.league_name} sx={TAB_LABEL_SX}>
              {l.league_name}
            </Box>
          ),
        }))}
        value={current!.league_id}
        onChange={pick}
        label="Liga"
        variant="track"
        size={44}
        idPrefix="raspored"
        sx={{
          "& [role=tab]": {fontSize: 15, height: "auto", minHeight: 44, whiteSpace: "normal", py: "5px", px: "16px"},
          width: "auto",
          maxWidth: "60vw",
          flex: "0 1 auto",
          minWidth: 0,
        }}
      />
    ) : null;

  const loadError = error ?? other.error;
  const loading = !schedule || (otherId != null && !other.nights);
  let body: React.ReactNode;
  if (loadError && !shown) body = <ErrorNote onRetry={error ? reload : other.reload}>{loadError}</ErrorNote>;
  else if (loading && !shown) body = <CenteredSpinner />;
  else if (!shown)
    body = (
      <Card>
        <EmptyState>Još nisi u nijednoj ligi, a nijedna liga nije odabrana.</EmptyState>
      </Card>
    );
  else body = <Schedule shown={shown} today={today} desktop={isDesktop} />;

  // with the league in the tabs, the eyebrow names only the team, so a long league name can't push it out
  const eyebrow = !shown ? "Liga" : tabs && shown.team ? shown.team : [shown.leagueName, shown.team].filter(Boolean).join(" · ");

  if (isDesktop) {
    return (
      <DesktopShell active="raspored" eyebrow={eyebrow} title="Raspored" right={tabs}>
        <Box {...(tabs ? tabPanelProps("raspored", current!.league_id) : {})} sx={{flex: 1, minHeight: 0, display: "flex", flexDirection: "column"}}>
          {body}
        </Box>
      </DesktopShell>
    );
  }

  return (
    <Screen fill>
      <PageBar title="Raspored" nav={nav} />
      <Box sx={{flex: "none", px: "4px", mt: "-4px", fontSize: 12.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.navy, ...ellipsis}}>
        {eyebrow}
      </Box>
      {tabs}
      <Box {...(tabs ? tabPanelProps("raspored", current!.league_id) : {})} sx={{flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: "14px"}}>
        {body}
      </Box>
    </Screen>
  );
}

// "19:30 · Caffe bar Kartaš ↗" on the navy card: a link to Google Maps when the place has one, else only the text. me:
// the team's own place of a two-place night, white with "Vi" (Claude Design 02 A).
function PlacePill({time, place, me = false}: {time: string | undefined; place: NightLocation; me?: boolean}) {
  const map = place.url && isSafeUrl(place.url) ? place.url : null;
  const label = gatheringLabel(time, place);
  const vi = me && (
    <Box component="span" aria-label="vaša lokacija" sx={{height: 20, px: "7px", borderRadius: "6px", background: color.navy, color: color.white, fontSize: 11, display: "flex", alignItems: "center", flex: "none"}}>
      Vi
    </Box>
  );
  const sx = {
    alignSelf: "flex-start",
    maxWidth: "100%",
    boxSizing: "border-box",
    minHeight: 36,
    mt: "6px",
    display: "flex",
    alignItems: "center",
    gap: "6px",
    px: "12px",
    py: "6px",
    borderRadius: "18px",
    background: me ? color.white : tint.creamOnNavy[16],
    color: me ? color.navy : color.white,
    fontSize: 13.5,
    fontWeight: 700,
    lineHeight: 1.3,
    textDecoration: "none",
    "& svg": {fontSize: 18, color: color.cream, flex: "none"},
  } as const;
  return map ? (
    <Box component="a" {...mapLinkProps(map)} aria-label={`${label}${me ? ", vaša lokacija" : ""}, otvori kartu`} sx={{...buttonBase, ...sx, "&:hover": {background: me ? color.paper : tint.creamOnNavy[24]}, ...(me && {"& svg": {fontSize: 18, color: color.navy, flex: "none"}})}}>
      <PlaceRoundedIcon aria-hidden />
      <span>{label} ↗</span>
      {vi}
    </Box>
  ) : (
    <Box component="span" sx={{...sx, ...(me && {"& svg": {fontSize: 18, color: color.navy, flex: "none"}})}}>
      <PlaceRoundedIcon aria-hidden />
      <span>{label}</span>
      {vi}
    </Box>
  );
}

function Schedule({shown, today, desktop}: {shown: Shown; today: string; desktop: boolean}) {
  // with a place, a night's time goes with it on the line under the date; without one it stays after the date, as
  // before
  const dateLabel = (night: string) => (shown.places[night] ? nightLabel(night) : nightTimeLabel(night, shown.times[night]));
  const nextIndex = nextNightIndex(shown.nights, today);
  const next = nextIndex >= 0 ? shown.nights[nextIndex] : null;
  const playedCount = shown.nights.filter((n) => shown.played.has(n)).length;
  const left = nextIndex >= 0 ? shown.nights.length - nextIndex : 0;
  const hasNights = shown.nights.length > 0;
  // after the season the card shows the last night
  const cardNight = next ?? shown.nights[shown.nights.length - 1];
  const cardTitle = next === today ? "Večeras" : next ? "Sljedeća večer" : "Zadnja večer";

  // without nights the list says so, and there is no card
  const nextCard = hasNights && (
    <Box component="section" aria-label={cardTitle} sx={{flex: "none", borderRadius: "22px", background: color.navy, color: color.white, p: "16px 18px", display: "flex", alignItems: "center", gap: "14px"}}>
      <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "4px"}}>
        <Box component="span" sx={{fontSize: 12.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.cream}}>
          {cardTitle}
        </Box>
        <Box component="span" sx={{fontFamily: font.display, fontSize: 26, fontWeight: 800, lineHeight: 1.05}}>
          {dateLabel(cardNight)}
        </Box>
        {shown.gatherings[cardNight] && (
          <Box component="span" sx={{fontSize: 14, fontWeight: 700, color: color.white}}>
            Okupljanje od {shown.gatherings[cardNight]}
          </Box>
        )}
        <Box component="span" sx={{fontSize: 14, color: color.cream}}>
          {nightsLeftLabel(left)}
        </Box>
        {shown.places[cardNight] && shown.secondPlaces[cardNight] ? (
          <>
            {!shown.slots[cardNight] && (
              <Box component="span" sx={{fontSize: 14, color: color.cream}}>
                Još niste raspoređeni.
              </Box>
            )}
            <Box sx={{display: "flex", flexWrap: "wrap", gap: "0 8px"}}>
              <PlacePill time={shown.times[cardNight]} place={shown.places[cardNight]} me={shown.slots[cardNight] === 1} />
              <PlacePill time={undefined} place={shown.secondPlaces[cardNight]} me={shown.slots[cardNight] === 2} />
            </Box>
          </>
        ) : (
          shown.places[cardNight] && <PlacePill time={shown.times[cardNight]} place={shown.places[cardNight]} />
        )}
      </Box>
      <EventRoundedIcon aria-hidden sx={{fontSize: 34, color: color.cream}} />
    </Box>
  );

  const ask = shown.askNight && (
    <Box
      component={TransitionLink}
      href={`/burza/novi/zamjena?league=${shown.leagueId}&night=${shown.askNight}`}
      sx={{...buttonBase, flex: "none", height: 52, borderRadius: "16px", border: `1.5px solid ${color.borderControl}`, background: color.white, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: 16, fontWeight: 600, textDecoration: "none", "& svg": {fontSize: 22}}}
    >
      <PersonSearchRoundedIcon aria-hidden />
      Nađi zamjenu
    </Box>
  );

  const list = (
    <Box sx={{flex: desktop ? 1 : "none", minHeight: 0, display: "flex", flexDirection: "column", gap: "10px"}}>
      {hasNights && (
        <Box component="h2" sx={{m: 0, px: "6px", fontSize: 13, fontWeight: 600, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted}}>
          {nightsCountLabel(shown.nights.length, playedCount)}
        </Box>
      )}
      {/* On the phone the whole page scrolls, so the list is never a scroller of its own: with many nights (a league
          with 480 of them) a card that can scroll even a fraction of a pixel catches the finger and nothing moves on
          Android, where the gesture stays with the box it started in. */}
      <Card
        component="ol"
        sx={{listStyle: "none", m: 0, p: 0, ...(desktop ? {overflowY: "auto", overscrollBehavior: "contain", flex: 1} : {overflow: "clip", flex: "none"}), minHeight: 0}}
      >
        {!hasNights ? (
          <EmptyState>Admin još nije upisao večeri lige.</EmptyState>
        ) : (
          shown.nights.map((night, i) => {
            const isNext = i === nextIndex;
            const pill = rasporedPill(night, isNext, i === shown.nights.length - 1, today, shown.played.has(night));
            const past = night < today;
            const place = shown.places[night];
            const second = shown.secondPlaces[night] ?? null;
            const slot = shown.slots[night] ?? null;
            // the map of the team's place (the first place before Podjela)
            const mapPlace = second && slot === 2 ? second : place;
            const own = shown.own.has(night);
            return (
              <Box
                component="li"
                key={night}
                aria-current={isNext ? "date" : undefined}
                sx={{minHeight: 56, boxSizing: "border-box", py: "6px", display: "flex", alignItems: "center", gap: "12px", px: "16px", borderBottom: i < shown.nights.length - 1 ? `1px solid ${color.line}` : "none", background: isNext ? color.cream2 : "transparent", boxShadow: isNext ? shadow.mineBar : "none"}}
              >
                <Box component="span" sx={{width: 26, flex: "none", fontSize: 14, fontWeight: 700, color: color.muted, ...tabular}}>
                  {i + 1}
                </Box>
                <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "1px"}}>
                  <Box component="span" sx={{fontSize: 16, fontWeight: isNext ? 700 : 600, color: past ? color.muted : color.ink}}>
                    {dateLabel(night)}
                  </Box>
                  {place ? (
                    <GatheringLine
                      time={shown.times[night]}
                      place={place}
                      second={second}
                      mine={slot}
                      plain
                      wrap
                      mark={own ? (second ? "Dvije lokacije" : "Drugo vrijeme ili mjesto") : null}
                      size={12.5}
                    />
                  ) : null}
                </Box>
                {pill && (
                  <Box
                    component="span"
                    sx={{
                      height: 26,
                      display: "flex",
                      alignItems: "center",
                      px: "10px",
                      borderRadius: "9px",
                      background: PILL[pill].bg,
                      color: PILL[pill].ink,
                      fontSize: 12.5,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {RASPORED_PILL[pill]}
                  </Box>
                )}
                {!past && <MapButton place={mapPlace} label={`Karta: ${mapPlace?.name ?? ""}, ${nightLabel(night)}`} />}
              </Box>
            );
          })
        )}
      </Card>
    </Box>
  );

  if (desktop) {
    return (
      <Box sx={{flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "380px minmax(0,1fr)", gap: "20px"}}>
        <Box sx={{display: "flex", flexDirection: "column", gap: "16px", minHeight: 0, overflowY: "auto"}}>
          {nextCard}
          {shown.players.length > 0 && (
            <Card component="section" aria-label="Ekipa" sx={{p: "18px", display: "flex", flexDirection: "column", gap: "12px"}}>
              <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 22, fontWeight: 800}}>
                {shown.team}
              </Box>
              {shown.players.map((p) => (
                <Box key={p.id} sx={{display: "flex", alignItems: "center", gap: "10px", fontSize: 15}}>
                  <InitialsAvatar name={p.name} src={p.photo_url} size={32} sx={{fontSize: 11}} />
                  {/* the name and, under it, the handle: the username is public (#88) */}
                  <Box sx={{minWidth: 0, display: "flex", flexDirection: "column"}}>
                    <Box component="span" sx={ellipsis}>
                      {p.name}
                    </Box>
                    <Box component="span" sx={{fontSize: 12.5, color: color.muted, ...ellipsis}}>
                      @{p.username}
                    </Box>
                  </Box>
                  {p.me && (
                    <Box component="span" sx={{color: color.muted}}>
                      (ti)
                    </Box>
                  )}
                </Box>
              ))}
            </Card>
          )}
          {ask}
        </Box>
        {list}
      </Box>
    );
  }

  return (
    <>
      {nextCard}
      <Box sx={{flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column", gap: "10px", mx: "-20px", px: "20px", pb: "4px", "& > *": {flexShrink: 0}}}>
        {list}
      </Box>
      {/* the page's one action at the bottom (package 1b) */}
      {ask && <ActionBar>{ask}</ActionBar>}
    </>
  );
}
