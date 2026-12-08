"use client";

import {arrivalAPI} from "@/app/_fetchers/tournament";
import {leagueArrivalAPI} from "@/app/_fetchers/league/arrival";
import type {OpenTable} from "@/app/_hooks/useOpenTable";
import useStartGame from "@/app/_hooks/useStartGame";
import type {MyLeague} from "@/app/_interfaces/burza";
import type {MyLeagueArrival} from "@/app/_interfaces/leagueArrival";
import type {KoloTable, TournamentCard, TournamentResults} from "@/app/_interfaces/tournament";
import {isByeTeam} from "@/app/_lib/bye";
import {asksAdmin, leagueArrivalPhase} from "@/app/_lib/leagueArrival";
import {nightLabel, nightTimeLabel} from "@/app/_lib/nights";
import {formatLabel, rulesChips} from "@/app/_lib/tournaments";
import {blueTitle, isTableShape, lastTournamentTable, leagueCanLeave, leagueCardState, leagueLeaveSheet, leaguePlaceRow, leaveUnder, nextKoloOf, tournamentCanLeave, tournamentCardState, tournamentPlaceRow, type BlueKind, type BlueState, type PlaceRow} from "@/app/_lib/ui/blueCard";
import {tableKolo} from "@/app/_lib/ui/livePanel";
import {TransitionLink, useTransitionRouter} from "@/app/_lib/viewTransitions";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {mapLinkProps} from "@/app/_ui/gathering/Gathering";
import {NextNightPlaceholder} from "@/app/_ui/home/HomeCards";
import {InviteBox} from "@/app/_ui/home/InviteBox";
import {useNow} from "@/app/_ui/home/LeagueArrival";
import {StartCard} from "@/app/_ui/home/StartCard";
import {koloLabel} from "@/app/_ui/home/TonightCards";
import {buttonBase, ErrorNote, FitText, InitialsAvatar, TeamDot} from "@/app/_ui/sp";
import useConferences from "@/app/_hooks/useConferences";
import type {Conference} from "@/app/_lib/conferences";
import {clockOf, dayTimes, LEAVE_AT_TABLE, LEAVE_BETWEEN, LEAVE_BETWEEN_TOURNAMENT, LeaveRow} from "@/app/_ui/tournaments/DayParts";
import {TodayCard, tournamentHref} from "@/app/_ui/tournaments/PlayerParts";
import CallRoundedIcon from "@mui/icons-material/CallRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";
import LockClockRoundedIcon from "@mui/icons-material/LockClockRounded";
import LoginIcon from "@mui/icons-material/Login";
import NearMeIcon from "@mui/icons-material/NearMe";
import PersonOffRoundedIcon from "@mui/icons-material/PersonOffRounded";
import PlaceRoundedIcon from "@mui/icons-material/PlaceRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import {Box, keyframes} from "@mui/material";
import React, {useCallback, useEffect, useRef, useState} from "react";

// Početna's blue card on the phone ("Belatronika — navigacija" 01 A · Početna · sve plave kartice, grupirano;
// DECISIONS 117): one card for a league's night and for a tournament, only the name and the title differ. The state
// is picked by _lib/ui/blueCard.ts (unit tested); here it is drawn:
// - the night's card: the title (Sljedeća večer, Sljedeći turnir, Večeras, Turnir danas) and the date, "Liga" or the
//   tournament's format and its name, the team (its initials, the name, and a tournament's Prijavljeni / Lista čekanja),
//   Lokacija (time · place, Okupljanje od, the round Otvori u kartama), and one box: Pozovi društvo before the day,
//   Potvrda dolaska on it, Niste potvrdili dolazak, Otišli ste, Javi se adminu…
// - the table's card: STOL, the Kolo, the two teams or a line, the white round icon and the big word (Započni igru is
//   StartCard), with Odlazimo under it
// The only motion is the card's own feedback (answer 13): Tu smo presses, darkens and its tick turns into a
// ticked circle, then about two seconds later the card is Krećemo uskoro (Liga 5b); Tu smo · Želimo uskočiti turns cream
// while it sends, and about a second later the card is Uskačete sljedeće kolo (Liga 8a, 8b).

const eyebrowSx = {fontSize: 12.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase"} as const;

const navyCard = {flex: "none", borderRadius: "24px", background: color.navy, color: color.white, boxShadow: shadow.hero, boxSizing: "border-box"} as const;

// the new card after a press fades in (the canvas's turn from one card to the next), not when motion is reduced
const appear = keyframes`from { opacity: 0 } to { opacity: 1 }`;
const appearSx = {animation: `${appear} 280ms ease`, "@media (prefers-reduced-motion: reduce)": {animation: "none"}} as const;

// ---------- the night's card ----------

type TeamChip = {text: string; icon: "check" | "wait" | "radio"};

function NightCard({
  title,
  date,
  chevron = false,
  kindLine,
  name,
  nameHref,
  team,
  chip,
  place,
  onOpen,
  fade,
  children,
}: {
  title: string;
  date: React.ReactNode;
  chevron?: boolean;
  kindLine: string;
  name: string;
  nameHref?: string;
  team: string;
  chip?: TeamChip | null;
  place: PlaceRow | null;
  onOpen?: () => void;
  fade: boolean;
  children?: React.ReactNode;
}) {
  const nameSx = {fontFamily: font.display, fontSize: 30, fontWeight: 800, lineHeight: 1.02, overflowWrap: "anywhere"} as const;
  return (
    // a tournament's card opens the tournament from anywhere on it; its name is the link (for the keyboard and screen
    // readers), so the buttons inside stay buttons of their own
    <Box component="section" aria-label={title} onClick={onOpen} sx={{...navyCard, p: "18px", display: "flex", flexDirection: "column", gap: "14px", cursor: onOpen ? "pointer" : undefined, ...(fade ? appearSx : null)}}>
      <Box sx={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px"}}>
        <Box component="h2" sx={{m: 0, ...eyebrowSx, color: color.cream, whiteSpace: "nowrap"}}>
          {title}
        </Box>
        <Box sx={{display: "flex", alignItems: "center", gap: "4px", minWidth: 0}}>
          {date}
          {chevron && <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 26, color: color.cream}} />}
        </Box>
      </Box>
      <Box sx={{display: "flex", flexDirection: "column", gap: "4px"}}>
        <Box component="span" sx={{fontSize: 13, fontWeight: 700, color: color.cream}}>
          {kindLine}
        </Box>
        {nameHref ? (
          <Box
            component={TransitionLink}
            href={nameHref}
            aria-label={`${title}: ${name}`}
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
            sx={{...nameSx, color: "inherit", textDecoration: "none", outlineOffset: "3px"}}
          >
            {name}
          </Box>
        ) : (
          <Box sx={nameSx}>{name}</Box>
        )}
      </Box>
      <Box sx={{display: "flex", alignItems: "center", gap: "8px", fontSize: 15, minWidth: 0}}>
        <InitialsAvatar name={team} size={30} sx={{fontSize: 11, fontWeight: 800}} />
        {/* the team's name in three steps (FitText); the chip stays at the right */}
        <FitText sx={{flex: 1, fontWeight: 700}}>
          <Box component="strong" sx={{fontWeight: "inherit"}}>
            {team}
          </Box>
        </FitText>
        {chip && (
          <Box
            component="span"
            sx={{ml: "auto", height: 28, flex: "none", display: "flex", alignItems: "center", gap: "5px", p: "0 10px 0 9px", borderRadius: "14px", background: color.cream, color: color.navy, fontSize: 13, fontWeight: 800, whiteSpace: "nowrap", "& svg": {fontSize: 17}}}
          >
            {chip.text}
            {chip.icon === "check" ? <CheckCircleRoundedIcon aria-hidden /> : chip.icon === "wait" ? <HourglassTopRoundedIcon aria-hidden /> : <RadioButtonUncheckedRoundedIcon aria-hidden />}
          </Box>
        )}
      </Box>
      {place && <PlaceRow {...place} />}
      {children}
    </Box>
  );
}

// The date on the card; a league's opens Raspored (answer 29), a tournament's is the card's (the card opens it)
function DateChip({text, href}: {text: string; href?: string}) {
  const sx = {height: 32, display: "flex", alignItems: "center", gap: "6px", px: "10px", borderRadius: "10px", background: color.cream, color: color.navy, fontSize: 13, fontWeight: 800, whiteSpace: "nowrap", textDecoration: "none", "& svg": {fontSize: 18}} as const;
  const content = (
    <>
      <EventRoundedIcon aria-hidden />
      {text}
    </>
  );
  return href ? (
    <Box component={TransitionLink} href={href} aria-label={`Raspored, ${text}`} sx={{...buttonBase, ...sx}}>
      {content}
    </Box>
  ) : (
    <Box component="span" sx={sx}>
      {content}
    </Box>
  );
}

// Lokacija: "19:30 · Kartaš", "Okupljanje od 19:00" under it, and the round white Otvori u kartama when the place has a link
function PlaceRow({title, sub, map}: PlaceRow) {
  return (
    <Box sx={{display: "flex", flexDirection: "column", gap: "6px"}}>
      <Box component="span" sx={{...eyebrowSx, fontSize: 11, color: color.cream}}>
        Lokacija
      </Box>
      <Box sx={{display: "flex", alignItems: "center", gap: "10px", p: "10px 10px 10px 12px", minHeight: 64, boxSizing: "border-box", borderRadius: "14px", background: tint.creamOnNavy[16]}}>
        <PlaceRoundedIcon aria-hidden sx={{flex: "none", fontSize: 22, color: color.cream}} />
        <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "1px"}}>
          <Box component="strong" sx={{fontSize: 15, fontWeight: 700, lineHeight: 1.3, overflowWrap: "anywhere"}}>
            {title}
          </Box>
          {sub && (
            <Box component="span" sx={{fontSize: 13, lineHeight: 1.3, color: color.cream}}>
              {sub}
            </Box>
          )}
        </Box>
        {map && (
          <Box
            component="a"
            {...mapLinkProps(map)}
            aria-label="Otvori u kartama"
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
            sx={{...buttonBase, flex: "none", width: 44, height: 44, borderRadius: "22px", background: color.white, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 20}}}
          >
            <NearMeIcon aria-hidden />
          </Box>
        )}
      </Box>
    </Box>
  );
}

// One box under the card's rows: an icon and its title, then a line or a button. label: the region's name (Potvrda
// dolaska for every box of the team's arrival, so screen readers and the specs find it)
function CardBox({label, icon, title, tall = false, children}: {label?: string; icon?: React.ReactNode; title: string; tall?: boolean; children?: React.ReactNode}) {
  return (
    <Box component="section" aria-label={label ?? title} onClick={(e: React.MouseEvent) => e.stopPropagation()} sx={{display: "flex", flexDirection: "column", gap: "10px", p: "14px", borderRadius: "18px", background: tint.creamOnNavy[16], cursor: "default", ...(tall && {minHeight: 106, boxSizing: "border-box"})}}>
      <Box component="h3" sx={{m: 0, display: "flex", alignItems: "center", gap: "6px", ...eyebrowSx, color: color.cream, "& svg": {fontSize: 18}}}>
        {icon}
        {title}
      </Box>
      {children}
    </Box>
  );
}

function Line({children}: {children: React.ReactNode}) {
  return <Box sx={{fontSize: 14, lineHeight: 1.45, color: color.cream}}>{children}</Box>;
}

// Tu smo (Liga 4, 5, 5b): waits before the window (dimmed); pressed, it shrinks for a moment, goes cream
// and its tick becomes a ticked circle until the card turns
const press = keyframes`0% { transform: scale(1) } 35% { transform: scale(.94) } 100% { transform: scale(1) }`;
const pop = keyframes`0% { opacity: 0; transform: scale(.3) } 70% { opacity: 1; transform: scale(1.12) } 100% { opacity: 1; transform: scale(1) }`;

function ConfirmButton({waits, pressed, onPress}: {waits: boolean; pressed: boolean; onPress: () => void}) {
  return (
    <Box
      component="button"
      type="button"
      disabled={waits || pressed}
      aria-busy={pressed || undefined}
      onClick={onPress}
      sx={{
        ...buttonBase,
        flex: 1,
        height: 48,
        borderRadius: "14px",
        background: pressed ? color.creamPressed : color.white,
        color: color.navy,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "6px",
        fontSize: 15,
        fontWeight: 700,
        "&:disabled": {opacity: waits ? 0.45 : 1},
        ...(pressed && {animation: `${press} 260ms ease`}),
        "@media (prefers-reduced-motion: reduce)": {animation: "none", "& svg": {animation: "none"}},
      }}
    >
      {pressed ? (
        <CheckCircleRoundedIcon aria-hidden sx={{fontSize: 22, animation: `${pop} 320ms cubic-bezier(.3,1.6,.5,1)`}} />
      ) : (
        <CheckRoundedIcon aria-hidden sx={{fontSize: 20, "& path": {stroke: "currentColor", strokeWidth: 1.2}}} />
      )}
      Tu smo
    </Box>
  );
}

// Tu smo · Želimo uskočiti (Liga 8, 8a, 8b): cream while it sends
function JoinButton({pressed, onPress}: {pressed: boolean; onPress: () => void}) {
  return (
    <Box
      component="button"
      type="button"
      disabled={pressed}
      aria-pressed={pressed}
      onClick={onPress}
      sx={{...buttonBase, height: 50, borderRadius: "16px", background: pressed ? color.cream : color.white, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: 16, fontWeight: 700, "& svg": {fontSize: 20}, "&:disabled": {opacity: 1}}}
    >
      <LoginIcon aria-hidden />
      Tu smo · Želimo uskočiti
    </Box>
  );
}

// ---------- the table's card ----------

// The navy card of Započni igru's shape (StartCard on the phone): the STOL chip and the Kolo, the two teams or a title
// and a line, the white round icon, and the big word; note: a box of text above the word (Isključeni)
function TableShape({
  label,
  chip,
  kolo,
  teams,
  conferences,
  title,
  line,
  icon,
  big,
  note,
  fade,
}: {
  label: string;
  chip: React.ReactNode;
  kolo?: string | null;
  teams?: [string, string] | null;
  // Treseta: the two teams' conferences in a league that has them (a dot beside each team's initials), as Započni igru
  conferences?: [Conference | null, Conference | null] | null;
  title?: string;
  line?: string;
  icon: "hourglass" | "close" | "cup";
  big: string;
  note?: string;
  fade: boolean;
}) {
  return (
    <Box
      component="section"
      aria-label={label}
      sx={{...navyCard, minHeight: note ? 262 : 200, p: "20px 20px 22px 22px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "14px", ...(fade ? appearSx : null)}}
    >
      <Box sx={{display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "16px"}}>
        {/* the room up to the icon, so the teams' names (FitText) have a width to fit to */}
        <Box sx={{flex: 1, display: "flex", flexDirection: "column", gap: "18px", minWidth: 0}}>
          <Box sx={{display: "flex", alignItems: "center", gap: "8px"}}>
            <Box component="span" sx={{height: 24, display: "flex", alignItems: "center", px: "11px", borderRadius: "12px", background: color.cream, color: color.navy, fontSize: 11, fontWeight: 800, letterSpacing: ".08em", whiteSpace: "nowrap"}}>
              {chip}
            </Box>
            {kolo && (
              <Box component="span" sx={{fontSize: 13, fontWeight: 700, color: color.cream, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums"}}>
                {kolo}
              </Box>
            )}
          </Box>
          {teams ? (
            <Box sx={{display: "flex", flexDirection: "column", gap: "16px", minWidth: 0, fontSize: 17, fontWeight: 600, lineHeight: 1.2}}>
              {teams.map((name, i) => (
                <Box key={i} component="span" sx={{display: "flex", alignItems: "center", gap: "14px", minWidth: 0}}>
                  <InitialsAvatar name={name} size={26} sx={{fontSize: 10, fontWeight: 800, boxShadow: `0 0 0 2px ${tint.white[90]}`}} />
                  {conferences && <TeamDot color={conferences[i]?.color ?? null} ring onNavy label={conferences[i]?.name} />}
                  <FitText sx={{flex: 1}}>{name}</FitText>
                </Box>
              ))}
            </Box>
          ) : (
            <Box sx={{display: "flex", flexDirection: "column", gap: "2px"}}>
              <Box component="span" sx={{fontSize: 17, fontWeight: 600, lineHeight: 1.2}}>
                {title}
              </Box>
              {line && (
                <Box component="span" sx={{fontSize: 13, lineHeight: 1.35, color: color.cream}}>
                  {line}
                </Box>
              )}
            </Box>
          )}
        </Box>
        <Box component="span" aria-hidden sx={{width: 48, height: 48, flex: "none", borderRadius: "50%", background: color.white, color: icon === "close" ? color.red : color.navy, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 28}}}>
          {icon === "hourglass" ? <HourglassTopRoundedIcon /> : icon === "close" ? <CloseRoundedIcon /> : <EmojiEventsRoundedIcon />}
        </Box>
      </Box>
      {note && (
        <Box sx={{p: "12px 14px", borderRadius: "14px", background: tint.creamOnNavy[12], fontSize: 14, lineHeight: 1.4}}>{note}</Box>
      )}
      <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 30, fontWeight: 800, lineHeight: 1.02, whiteSpace: "nowrap"}}>
        {big}
      </Box>
    </Box>
  );
}

// the waiting cards of 01 A (Krećemo uskoro, Ovo kolo pauzirate, Uskačete sljedeće kolo, Čekate mjesto)
const WORDS = {
  starting: {label: "Krećemo uskoro", title: "Dolazak potvrđen", line: "Čim organizator objavi kolo, ovdje vidite svoj stol i protivnika.", big: "Krećemo uskoro"},
  bye: {label: "Sljedeći stol", title: "Ovo kolo pauzirate", line: "Zbog neparnog broja ekipa jedna ekipa dobiva pobjedu bez igre. Ovaj put ste to vi.", big: "Sljedeći stol"},
  joining: {label: "Sljedeći stol", title: "Uskačete sljedeće kolo", line: "Stol stiže čim organizator objavi kolo.", big: "Sljedeći stol"},
  waiting: {label: "Čekate mjesto", title: "Na listi čekanja", line: "Ulazite čim se mjesto oslobodi.", big: "Čekate mjesto"},
} as const;

// Odlazimo before the start: only the confirmation is taken back, so the team may still say it came
const LEAVE_BEFORE_START = {label: "Odlazimo", title: "Odlazite?", text: "Potvrda dolaska se poništava. Ako ipak ostanete, ponovno potvrdite dolazak."};

// a league team's Odlazimo sheet, as leagueLeaveSheet picks it
const LEAGUE_LEAVE = {atTable: LEAVE_AT_TABLE, between: LEAVE_BETWEEN, beforeStart: LEAVE_BEFORE_START};

const EXCLUDED_NOTE = "Organizator je vašu ekipu isključio iz turnira, najčešće zbog nedolaska za stol. Ako mislite da je riječ o pogrešci, javite se organizatoru.";

// ---------- the card's own feedback ----------

// A box's button sends, the card shows it pressed, and when the answer is in (at the earliest `hold` ms after the
// press: two seconds for Tu smo, one for Želimo uskočiti) the data is read again and the card turns,
// fading in. state: the card's state now; pressed lasts until it changes (a read that changes nothing, as the 30 s
// tick's, doesn't end it), the press fails, or 10 s pass.
function useCardAction(state: BlueState, onChanged: () => void) {
  const [pressed, setPressed] = useState<"confirm" | "join" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // the state the card had when the press's answer came in: the card after it fades in once
  const [turnFrom, setTurnFrom] = useState<BlueState | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => setPressed(null), [state]);
  const fade = turnFrom != null && turnFrom !== state;
  useEffect(() => {
    if (!fade) return;
    const id = window.setTimeout(() => setTurnFrom(null), 400);
    return () => window.clearTimeout(id);
  }, [fade]);
  useEffect(() => {
    if (!pressed) return;
    const id = window.setTimeout(() => setPressed(null), 10_000);
    return () => window.clearTimeout(id);
  }, [pressed]);
  // run: the request; then, once the hold is over, apply: what its answer shows at once (the league's arrival). The data
  // is read again also when the card has gone meanwhile (Početna turned to another status)
  const act = useCallback(
    async <T,>(which: "confirm" | "join", run: () => Promise<T>, apply?: (answer: T) => void) => {
      if (pressed) return;
      const from = state;
      setPressed(which);
      setError(null);
      const at = Date.now();
      try {
        const answer = await run();
        const wait = (which === "confirm" ? 2000 : 1000) - (Date.now() - at);
        if (wait > 0) await new Promise((r) => window.setTimeout(r, wait));
        if (alive.current) {
          setTurnFrom(from);
          apply?.(answer);
        }
        onChanged();
      } catch (e) {
        if (!alive.current) return;
        setPressed(null);
        setError(e instanceof Error ? e.message : "Nije spremljeno.");
      }
    },
    [pressed, state, onChanged]
  );
  return {pressed, error, fade, act};
}

// ---------- the league ----------

// A league's night as Početna's blue card. night: the card's night; today: the league night (until 08:00); openTable:
// Početna's own read of the player's table (the one its 30 s tick reads again, #85); onChanged: something here changed
// the team's evening (the schedule is read again)
export function LeagueBlueCard({league, night, today, openTable, onChanged}: {league: MyLeague; night: string; today: string; openTable: OpenTable | null; onChanged: () => void}) {
  const now = useNow();
  const tonight = night === today;
  // the arrival the last button press answered with, until the schedule comes in again
  const [answered, setAnswered] = useState<MyLeagueArrival | null>(null);
  useEffect(() => setAnswered(null), [league]);
  const game = useStartGame({scope: "league"});
  // Treseta: the conference dots on Sljedeći stol
  const conferences = useConferences(league.league_id);

  const arrival = tonight ? (answered ?? (league.arrival?.night === night ? league.arrival : null)) : null;
  const evening = tonight && league.tonight?.night === night ? league.tonight : null;
  const phase = arrival ? leagueArrivalPhase(arrival, now) : null;
  const team =
    arrival && phase
      ? {
          phase,
          here: arrival.arrival?.here === true,
          left: arrival.arrival != null && !arrival.arrival.here,
          lastRound: arrival.last_round,
          // Treseta: no sign-up bans on league nights (BELA_SYNC.md · Tu smo without the bans)
          banned: false,
          askAdmin: asksAdmin(arrival.two_places, arrival.slot),
        }
      : null;
  const state = leagueCardState({
    tonight,
    openTable: openTable != null,
    arrival: team,
    evening: evening && {kola: evening.kola, lastTable: evening.lastTable && {kolo: evening.lastTable.kolo, bye: evening.lastTable.bye}, lastKoloOut: evening.lastKoloOut},
  });
  const {pressed, error, fade, act} = useCardAction(state, onChanged);

  // Tu smo and Tu smo · Želimo uskočiti are the league's one confirm; the answer is the team's arrival
  const send = (which: "confirm" | "join") => act(which, () => leagueArrivalAPI(league.league_id, league.team_id, "confirm"), setAnswered);
  const leaveKind = leaveUnder(state, leagueCanLeave(team));
  const leave = leaveKind && (
    <LeaveRow
      {...LEAGUE_LEAVE[leagueLeaveSheet(leaveKind, team?.phase ?? null, evening?.kola ?? 0)]}
      onLeave={async () => {
        await leagueArrivalAPI(league.league_id, league.team_id, "leave");
        onChanged();
      }}
    />
  );

  if (isTableShape(state)) {
    const last = evening?.lastTable ?? null;
    return (
      <>
        {state === "table" && openTable ? (
          <StartCard table={openTable} starting={game.starting} onStart={game.start} errorId={game.error ? "start-error" : undefined} />
        ) : state === "next" && last ? (
          <TableShape label="Sljedeći stol" chip={`STOL ${last.table ?? "?"}`} kolo={`${koloLabel(last.kolo)} · ${last.score[0]} : ${last.score[1]}`} teams={[league.team_name, last.opponent ?? ""]}
            conferences={conferences.conferences.length ? [conferences.of(league.team_id), conferences.of(last.opponentId)] : null}
            icon="hourglass" big="Sljedeći stol" fade={fade} />
        ) : state === "bye" && last ? (
          <TableShape {...WORDS.bye} chip="STOL ?" kolo={koloLabel(last.kolo)} icon="hourglass" fade={fade} />
        ) : state === "joining" ? (
          // the night's next Kolo at the team's place (the league's Kola are counted out of those published tonight)
          <TableShape {...WORDS.joining} chip="STOL ?" kolo={`Kolo ${(evening?.kola ?? 0) + 1}`} icon="hourglass" fade={fade} />
        ) : (
          <TableShape {...WORDS.starting} chip="STOL ?" icon="hourglass" fade={fade} />
        )}
        {leave}
        {game.error && (
          <Box id="start-error">
            <ErrorNote>{game.error}</ErrorNote>
          </Box>
        )}
      </>
    );
  }

  const time = league.times[night];
  const row = leaguePlaceRow({
    time,
    gathering: league.gatherings?.[night],
    first: league.places?.[night] ?? null,
    second: league.secondPlaces?.[night] ?? null,
    slot: league.slots?.[night],
    tonight,
    state,
  });
  const title = blueTitle("league", tonight);
  // "sri 14. 10.", with the time when no Lokacija row says it
  const when = row ? nightLabel(night) : nightTimeLabel(night, time);
  return (
    <NightCard title={title} date={<DateChip text={when} href={`/raspored?league=${league.league_id}`} />} kindLine="Liga" name={league.league_name} team={league.team_name} place={row} fade={fade}>
      {state === "invite" && <InviteBox path={`/league/${league.league_id}/standings`} what="ligu" title={league.league_name} text={`Liga ${league.league_name}: sljedeća večer ${nightLabel(night)}.`} />}
      {state === "end" && <EndOfNight leagueId={league.league_id} night={night} kola={evening?.kola ?? 0} next={league.nights.find((x) => x > night) ?? null} />}
      {arrival && <ArrivalBox kind="league" state={state} opens={clockOf(arrival.opens)} closes={clockOf(arrival.start)} left={arrival.arrival != null && !arrival.arrival.here} pressed={pressed} onConfirm={() => send("confirm")} onJoin={() => send("join")} />}
      {error && <ErrorNote tone="dark">{error}</ErrorNote>}
    </NightCard>
  );
}

// Kraj večeri: every Kolo of the team's place is played; the next night, and the night's Dnevni poredak (not drawn on
// 01 A; the night's card keeps it)
function EndOfNight({leagueId, night, kola, next}: {leagueId: number; night: string; kola: number; next: string | null}) {
  return (
    <CardBox icon={<CheckCircleRoundedIcon aria-hidden />} title="Kraj večeri">
      <Line>
        {kola === 1 ? "Odigrano je jedino kolo večeras." : kola < 5 ? `Odigrana su sva ${kola} kola večeras.` : `Odigrano je svih ${kola} kola večeras.`} Hvala na igri!
        {next && (
          <>
            <br />
            {/* the date ends in its own full stop ("čet 26. 11.") */}
            Sljedeća večer je {nightLabel(next)}
          </>
        )}
      </Line>
      <Box
        component={TransitionLink}
        href={`/league/${leagueId}/daily-standings?date=${night}`}
        sx={{...buttonBase, height: 50, borderRadius: "16px", background: color.white, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: 16, fontWeight: 700, textDecoration: "none", "& svg": {fontSize: 22}}}
      >
        <EmojiEventsRoundedIcon aria-hidden />
        Dnevni poredak
      </Box>
    </CardBox>
  );
}

// ---------- Potvrda dolaska, the same box for a league and a tournament ----------

// opens, closes: when the window opens and when it closes (the night's or the tournament's start); left: the team came
// and left (Otišli ste in the league, Ekipa ne igra in a tournament)
function ArrivalBox({
  kind,
  state,
  opens,
  closes,
  left,
  pressed,
  onConfirm,
  onJoin,
}: {
  kind: BlueKind;
  state: BlueState;
  opens: string;
  closes: string;
  left: boolean;
  pressed: "confirm" | "join" | null;
  onConfirm: () => void;
  onJoin: () => void;
}) {
  const away = <PersonOffRoundedIcon aria-hidden />;
  const leftTitle = kind === "league" ? "Otišli ste" : "Ekipa ne igra";
  switch (state) {
    case "arrivalSoon":
    case "arrivalOpen": {
      const soon = state === "arrivalSoon";
      return (
        <CardBox label="Potvrda dolaska" icon={soon ? <LockClockRoundedIcon aria-hidden /> : <RadioButtonUncheckedRoundedIcon aria-hidden />} title={soon ? `Potvrda dolaska od ${opens}` : `Potvrdite dolazak do ${closes}`}>
          <Box sx={{display: "flex"}}>
            <ConfirmButton waits={soon} pressed={pressed === "confirm"} onPress={onConfirm} />
          </Box>
        </CardBox>
      );
    }
    case "missed":
    case "left":
      return (
        <CardBox label="Potvrda dolaska" icon={away} title={state === "left" ? leftTitle : "Niste potvrdili dolazak"}>
          <JoinButton pressed={pressed === "join"} onPress={onJoin} />
        </CardBox>
      );
    case "tooLate":
      return (
        <CardBox label="Potvrda dolaska" icon={away} title={left ? leftTitle : "Niste potvrdili dolazak"} tall>
          <Line>
            {left
              ? `Zadnje kolo je već ${kind === "league" ? "krenulo" : "složeno"}, pa se više ne može uskočiti. Vidimo se sljedeći put!`
              : `${kind === "league" ? "Večeras" : "Danas"} ste propustili potvrdu, a zadnje kolo je već ${kind === "league" ? "krenulo" : "složeno"}. Vidimo se sljedeći put!`}
          </Line>
        </CardBox>
      );
    case "askAdmin":
      return (
        <CardBox label="Potvrda dolaska" icon={<CallRoundedIcon aria-hidden />} title="Javi se adminu" tall>
          <Line>
            Još niste raspoređeni na lokaciju.
            <br />
            Čim vas admin rasporedi, potvrdite dolazak.
          </Line>
        </CardBox>
      );
    default:
      return null;
  }
}

// ---------- the tournament ----------

// A tournament the player's team is in (or waits for) as Početna's blue card. today: the calendar day; openTable:
// Početna's read of the player's table; results: the tournament's Poredak i rezultati while it is played (for the table
// just played, Sljedeći stol); onChanged: a button here changed the team's day (the tournaments are read again)
// live: the tournament is Početna's status 3, whose results are read for this card (null until they come in)
export function TournamentBlueCard(props: {t: TournamentCard; today: string; openTable: OpenTable | null; results?: TournamentResults | null; live?: boolean; onChanged: () => void}) {
  return props.t.me ? <TournamentTeamCard {...props} me={props.t.me} /> : null;
}

function TournamentTeamCard({
  t,
  me,
  today,
  openTable,
  results = null,
  live = false,
  onChanged,
}: {
  t: TournamentCard;
  me: NonNullable<TournamentCard["me"]>;
  today: string;
  openTable: OpenTable | null;
  results?: TournamentResults | null;
  live?: boolean;
  onChanged: () => void;
}) {
  const router = useTransitionRouter();
  const game = useStartGame({scope: "tournament"});

  const atTable = openTable != null && openTable.tournamentId === t.id;
  const last = results ? lastTournamentTable<KoloTable>(results.kolos, results.my_team_id ?? me.team_id, isByeTeam) : null;
  const beforeDay = t.date > today;
  const closed = t.phase === "active" || t.day?.phase === "closed";
  const mine = {waiting: me.status === "WAITING", arrival: me.arrival != null, active: me.active, excluded: me.excluded != null, playsFrom: me.plays_from};
  const state = tournamentCardState({
    beforeDay,
    openTable: atTable,
    me: mine,
    dayPhase: t.day?.phase ?? "none",
    started: t.phase === "active",
    lastKoloMade: t.last_kolo_made,
    last: last && {kolo: last.kolo, bye: last.bye, final: last.kolo >= t.rounds},
  });
  const {pressed, error, fade, act} = useCardAction(state, onChanged);
  const leaveKind = leaveUnder(state, tournamentCanLeave(mine, closed));
  const leave = leaveKind && (
    <LeaveRow
      {...(leaveKind === "atTable" ? LEAVE_AT_TABLE : closed ? LEAVE_BETWEEN_TOURNAMENT : LEAVE_BEFORE_START)}
      onLeave={async () => {
        // before the start the confirmation is taken back (Ipak otkazujemo), after it the team leaves; the card's read can
        // be up to 30 s behind the start, so a refused take-back is a leave
        if (closed) await arrivalAPI(t.id, "leave");
        else await arrivalAPI(t.id, "cancel").catch(() => arrivalAPI(t.id, "leave"));
        onChanged();
      }}
    />
  );
  const send = (which: "confirm" | "join") => act(which, () => arrivalAPI(t.id, which));

  // being played, the team's last table comes from the results: until they are in, the card's frame (the standings under
  // it say when they can't be read)
  if (live && !results && t.phase === "active" && (state === "starting" || state === "plain")) return <NextNightPlaceholder />;

  if (isTableShape(state)) {
    const published = results ? results.kolos.filter((k) => k.published).length : t.live_kolo ?? t.completed_kolos;
    const kolo = (k: number) => koloLabel([k, t.rounds]);
    const opponent = last ? (last.opponentSide === 2 ? last.row.team2.team_name : last.row.team1.team_name) : "";
    const played = last && `${kolo(last.kolo)} · ${last.score[0]} : ${last.score[1]}`;
    return (
      <>
        {state === "table" && openTable ? (
          <StartCard table={{...openTable, kolo: tableKolo(openTable, t.rounds)}} starting={game.starting} onStart={game.start} />
        ) : state === "excluded" ? (
          <TableShape label="Isključeni" chip={kolo(me.excluded?.kolo ?? Math.max(1, published)).toUpperCase()} title="Isključeni ste iz turnira" icon="close" big="Isključeni" note={EXCLUDED_NOTE} fade={fade} />
        ) : state === "done" && last?.bye ? (
          // the bye in the last Kolo: the team's tournament is over too
          <TableShape label="Kraj turnira" title={WORDS.bye.title} line={WORDS.bye.line} chip="STOL ?" kolo={kolo(last.kolo)} icon="cup" big="Kraj turnira" fade={fade} />
        ) : state === "next" ? (
          // between a tournament's Kolos the card the user picked over 01 A's Sljedeći stol (29.11., DECISIONS 117): Turniri's
          // day card, "Turnir · čekanje stola" (STOL ?, Kolo n/ukupno, Protivnik nakon ždrijeba, Kolo n uskoro)
          <TodayCard t={t} />
        ) : state === "done" && last ? (
          <TableShape label="Kraj turnira" chip={`STOL ${last.table ?? "?"}`} kolo={played} teams={[me.team_name, opponent]} icon="cup" big="Kraj turnira" fade={fade} />
        ) : state === "bye" && last ? (
          <TableShape {...WORDS.bye} chip="STOL ?" kolo={kolo(last.kolo)} icon="hourglass" fade={fade} />
        ) : state === "joining" ? (
          <TableShape {...WORDS.joining} chip="STOL ?" kolo={kolo(me.plays_from ?? nextKoloOf(published, t.rounds))} icon="hourglass" fade={fade} />
        ) : state === "waiting" ? (
          <TableShape {...WORDS.waiting} chip={kolo(nextKoloOf(published, t.rounds)).toUpperCase()} icon="hourglass" fade={fade} />
        ) : (
          <TableShape {...WORDS.starting} chip="STOL ?" icon="hourglass" fade={fade} />
        )}
        {leave}
        {game.error && <ErrorNote>{game.error}</ErrorNote>}
      </>
    );
  }

  const title = blueTitle("tournament", !beforeDay);
  const row = tournamentPlaceRow(t);
  const waiting = me.status === "WAITING";
  // on the day, until the team confirms, its chip has the empty circle of Potvrdite dolazak (Turnir 4)
  const chip: TeamChip = waiting ? {text: "Lista čekanja", icon: "wait"} : {text: "Prijavljeni", icon: state === "arrivalSoon" || state === "arrivalOpen" ? "radio" : "check"};
  const {opens, closes} = dayTimes(t);
  return (
    <NightCard
      title={title}
      date={<DateChip text={row ? nightLabel(t.date) : nightTimeLabel(t.date, t.start_time)} />}
      chevron
      kindLine={`${formatLabel(t.rounds, t.matches_per_round)}${rulesChips(t)}`}
      name={t.name}
      nameHref={tournamentHref(t.id)}
      team={me.team_name}
      chip={chip}
      place={row}
      onOpen={() => router.push(tournamentHref(t.id))}
      fade={fade}
    >
      {state === "invite" && <InviteBox path={tournamentHref(t.id)} what="turnir" title={t.name} text={`Turnir ${t.name}, ${nightLabel(t.date)}. Prijavi ekipu!`} />}
      <ArrivalBox kind="tournament" state={state} opens={opens} closes={closes} left={me.arrival != null && !waiting} pressed={pressed} onConfirm={() => send("confirm")} onJoin={() => send("join")} />
      {error && <ErrorNote tone="dark">{error}</ErrorNote>}
    </NightCard>
  );
}

