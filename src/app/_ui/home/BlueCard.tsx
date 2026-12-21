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
import {ONE_LINE_STEPS, TWO_LINE_STEPS} from "@/app/_lib/ui/fitText";
import {blueTitle, endCard, isTableShape, lastTournamentTable, leagueCanLeave, leagueCardState, leagueLeaveSheet, leaguePlaceRow, leaveUnder, nextKoloOf, tournamentCanLeave, tournamentCardState, tournamentPlaceRow, type BlueKind, type BlueState, type EndRecord, type PlaceRow} from "@/app/_lib/ui/blueCard";
import {tableKolo} from "@/app/_lib/ui/livePanel";
import {cardKolo, droppedCard, stagedEndTitle, stagedNext, stagedTeamDone, stageTableLabel} from "@/app/_lib/ui/tournamentStageUi";
import {TransitionLink, useTransitionRouter} from "@/app/_lib/viewTransitions";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {mapLinkProps} from "@/app/_ui/gathering/Gathering";
import {TeamNameLink} from "@/app/_ui/teams/TeamNameLink";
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
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import LockClockRoundedIcon from "@mui/icons-material/LockClockRounded";
import LoginIcon from "@mui/icons-material/Login";
import NearMeIcon from "@mui/icons-material/NearMe";
import PersonOffRoundedIcon from "@mui/icons-material/PersonOffRounded";
import PlaceRoundedIcon from "@mui/icons-material/PlaceRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import TrendingDownRoundedIcon from "@mui/icons-material/TrendingDownRounded";
import TrendingFlatRoundedIcon from "@mui/icons-material/TrendingFlatRounded";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import {Box, keyframes} from "@mui/material";
import React, {useCallback, useEffect, useRef, useState} from "react";

// Početna's blue card on the phone ("Belatronika — navigacija" 01 A · Početna · sve plave kartice, grupirano;
// DECISIONS 117): one card for a league's night and for a tournament, only the name and the title differ. The state
// is picked by _lib/ui/blueCard.ts (unit tested); here it is drawn:
// - the night's card: the title (Sljedeća večer, Sljedeći turnir, Večeras, Turnir danas, Kraj večeri, Kraj turnira),
//   the date only on a card that looks ahead (Sljedeća večer, Sljedeći turnir), the league's or tournament's name, the
//   team (its initials, the name, and a tournament's Prijavljeni / Lista čekanja or the end's rating change), the place
//   (time · place, Okupljanje od, the round Otvori u kartama) or the end's numbers, and one box: Pozovi ekipu before
//   the day, Potvrda dolaska on it, Niste potvrdili dolazak, Otišli ste, Javi se adminu, Odigrano svih n kola…
// - the table's card: STOL, the Kolo, the two teams or a line, and the big word (Započni igru is StartCard), with
//   Odlazimo under it
// Sizes as the canvas Piatnik Bela Liga · Plave kartice draws them (8. 12., DECISIONS 136).
// The only motion is the card's own feedback (answer 13): Tu smo presses, darkens and its tick turns into a
// ticked circle, then about two seconds later the card is Krećemo uskoro (Liga 5b); Tu smo · Želimo uskočiti turns cream
// while it sends, and about a second later the card is Uskačete sljedeće kolo (Liga 8a, 8b).

const eyebrowSx = {fontSize: 12.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase"} as const;

const navyCard = {flex: "none", borderRadius: "24px", background: color.navy, color: color.white, boxShadow: shadow.hero, boxSizing: "border-box"} as const;

// the new card after a press fades in (the canvas's turn from one card to the next), not when motion is reduced
const appear = keyframes`from { opacity: 0 } to { opacity: 1 }`;
const appearSx = {animation: `${appear} 280ms ease`, "@media (prefers-reduced-motion: reduce)": {animation: "none"}} as const;

// ---------- the night's card ----------

// the cream pill at the end of the team's row: Prijavljeni / Lista čekanja, or the end's rating change
const pillSx = {ml: "auto", height: 24, flex: "none", display: "flex", alignItems: "center", gap: "4px", px: "10px", boxSizing: "border-box", borderRadius: "12px", background: color.cream, color: color.navy, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", "& svg": {fontSize: 14}} as const;

// the league's or tournament's name: 28 px, its lines as tight as the canvas draws them
const NAME_LINE = 1.02;

function NightCard({
  title,
  date,
  chevron = false,
  name,
  nameHref,
  team,
  teamId,
  pill,
  place,
  onOpen,
  fade,
  children,
}: {
  title: string;
  date?: React.ReactNode;
  chevron?: boolean;
  name: string;
  nameHref?: string;
  team: string;
  teamId?: number;
  pill?: React.ReactNode;
  place: PlaceRow | null;
  onOpen?: () => void;
  fade: boolean;
  children?: React.ReactNode;
}) {
  return (
    // a tournament's card opens the tournament from anywhere on it; its name is the link (for the keyboard and screen
    // readers), so the buttons inside stay buttons of their own
    <Box component="section" aria-label={title} onClick={onOpen} sx={{...navyCard, p: "18px", display: "flex", flexDirection: "column", gap: "14px", cursor: onOpen ? "pointer" : undefined, ...(fade ? appearSx : null)}}>
      {/* the row keeps its 24 px without the date (Večeras, Turnir danas), so every night's card is as tall */}
      <Box sx={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", minHeight: 24}}>
        <Box component="h2" sx={{m: 0, ...eyebrowSx, color: color.cream, whiteSpace: "nowrap"}}>
          {title}
        </Box>
        <Box sx={{display: "flex", alignItems: "center", gap: "4px", minWidth: 0}}>
          {date}
          {chevron && <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 22, color: color.cream}} />}
        </Box>
      </Box>
      {/* the name's place is two lines high on every card, and a name on one line sits in the middle of it, so cards
          side by side are as tall; a name longer than two lines goes a bit smaller, then ends in "…" (option C of long
          names, TWO_LINE_STEPS; the user, 8.12., DECISIONS 143) */}
      <Box sx={{fontFamily: font.display, fontSize: 28, fontWeight: 800, lineHeight: NAME_LINE, height: `${2 * NAME_LINE}em`, display: "flex", flexDirection: "column", justifyContent: "center"}}>
        {nameHref ? (
          <Box
            component={TransitionLink}
            href={nameHref}
            aria-label={`${title}: ${name}`}
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
            sx={{display: "block", color: "inherit", textDecoration: "none", outlineOffset: "3px"}}
          >
            <FitText steps={TWO_LINE_STEPS}>{name}</FitText>
          </Box>
        ) : (
          <FitText steps={TWO_LINE_STEPS}>{name}</FitText>
        )}
      </Box>
      <Box sx={{display: "flex", alignItems: "center", gap: "8px", fontSize: 15, minWidth: 0}}>
        <InitialsAvatar name={team} size={30} sx={{fontSize: 11, fontWeight: 800}} />
        {/* the team's name in three steps (FitText); the pill stays at the right */}
        <FitText sx={{flex: 1, fontWeight: 700}}>
          <Box component="strong" sx={{fontWeight: "inherit"}}>
            {/* the team's name opens its page; the tap stays off the card (a tournament's card opens the tournament) */}
            {teamId != null ? (
              <Box component="span" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
                <TeamNameLink teamId={teamId} sx={{"&:focus-visible": {outline: `2px solid ${color.cream}`, outlineOffset: "2px"}}}>
                  {team}
                </TeamNameLink>
              </Box>
            ) : (
              team
            )}
          </Box>
        </FitText>
        {pill}
      </Box>
      {place && <PlaceRow {...place} />}
      {children}
    </Box>
  );
}

// The date on a card that looks ahead (Sljedeća večer, Sljedeći turnir; none on the day); a league's opens Raspored
// (answer 29), a tournament's is the card's (the card opens it). As tall as the team's pill.
function DateChip({text, href}: {text: string; href?: string}) {
  const sx = {height: 24, display: "flex", alignItems: "center", gap: "5px", p: "0 10px 0 8px", borderRadius: "12px", background: color.cream, color: color.navy, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", textDecoration: "none", "& svg": {fontSize: 14}} as const;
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

// The place's row: "19:30 · Kartaš", "Okupljanje od 19:00" under it, and the round white Otvori u kartama when the place
// has a link; no "Lokacija" heading above it (the pin says it), only its name for screen readers. Always 64 px: the
// title stays on one line, a bit smaller if it must, then "…" on the place's name; never two lines (option B of long
// names, ONE_LINE_STEPS; the user, 8.12., DECISIONS 137)
function PlaceRow({title, sub, map}: PlaceRow) {
  return (
    <Box role="group" aria-label="Lokacija" sx={{display: "flex", flexDirection: "column"}}>
      <Box sx={{display: "flex", alignItems: "center", gap: "10px", p: "10px 10px 10px 12px", height: 64, boxSizing: "border-box", borderRadius: "14px", background: tint.creamOnNavy[16]}}>
        <PlaceRoundedIcon aria-hidden sx={{flex: "none", fontSize: 22, color: color.cream}} />
        <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "1px"}}>
          <FitText steps={ONE_LINE_STEPS} sx={{fontSize: 15, fontWeight: 700, lineHeight: 1.3}}>
            <Box component="strong" sx={{fontWeight: "inherit"}}>
              {title}
            </Box>
          </FitText>
          {sub && (
            <Box component="span" sx={{fontSize: 13, lineHeight: 1.3, color: color.cream, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>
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
// dolaska for every box of the team's arrival, so screen readers and the specs find it). text: a box with a line and no
// button is as tall as one with a 46 px button, so the cards match
function CardBox({label, icon, title, text = false, children}: {label?: string; icon?: React.ReactNode; title: string; text?: boolean; children?: React.ReactNode}) {
  return (
    <Box component="section" aria-label={label ?? title} onClick={(e: React.MouseEvent) => e.stopPropagation()} sx={{display: "flex", flexDirection: "column", gap: "10px", p: "14px", borderRadius: "18px", background: tint.creamOnNavy[16], cursor: "default", ...(text && {minHeight: 102, boxSizing: "border-box"})}}>
      <Box component="h3" sx={{m: 0, display: "flex", alignItems: "center", gap: "6px", ...eyebrowSx, fontSize: 12, color: color.cream, "& svg": {fontSize: 14}}}>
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

// The white button of a box: 46 px, 15 px, a 20 px icon, as every box button on the canvas (Podijeli, Tu smo, Dnevni
// poredak, Poredak turnira)
export const boxButtonSx = {...buttonBase, height: 46, borderRadius: "14px", background: color.white, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: 15, fontWeight: 700, textDecoration: "none", "& svg": {fontSize: 20}} as const;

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
        ...boxButtonSx,
        flex: 1,
        background: pressed ? color.creamPressed : color.white,
        "&:disabled": {opacity: waits ? 0.45 : 1},
        ...(pressed && {animation: `${press} 260ms ease`}),
        "@media (prefers-reduced-motion: reduce)": {animation: "none", "& svg": {animation: "none"}},
      }}
    >
      {pressed ? (
        <CheckCircleRoundedIcon aria-hidden sx={{fontSize: 20, animation: `${pop} 320ms cubic-bezier(.3,1.6,.5,1)`}} />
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
      sx={{...boxButtonSx, background: pressed ? color.cream : color.white, "&:disabled": {opacity: 1}}}
    >
      <LoginIcon aria-hidden />
      Tu smo · Želimo uskočiti
    </Box>
  );
}

// ---------- the table's card ----------

// The navy card of Započni igru's shape (StartCard on the phone): the STOL chip and the Kolo, the two teams or a title
// and a line, and the big word; note: a box of text above the word (Isključeni). No round icon (canvas Plave kartice,
// 8. 12.): the left column takes the card's width.
function TableShape({
  label,
  chip,
  kolo,
  teams,
  conferences,
  title,
  line,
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
  big: string;
  note?: React.ReactNode;
  fade: boolean;
}) {
  return (
    <Box
      component="section"
      aria-label={label}
      sx={{...navyCard, minHeight: 194, p: "20px 20px 22px 22px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "14px", ...(fade ? appearSx : null)}}
    >
      <Box sx={{display: "flex", alignItems: "flex-start"}}>
        {/* the card's width, so the teams' names (FitText) have a width to fit to */}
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
      </Box>
      {note && (
        <Box sx={{p: "12px 14px", borderRadius: "14px", background: tint.creamOnNavy[12], fontSize: 14, lineHeight: 1.4}}>{note}</Box>
      )}
      <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 27, fontWeight: 800, lineHeight: 1.02, whiteSpace: "nowrap"}}>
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
          // the table just played, without its score (the user, 8. 12.)
          <TableShape label="Sljedeći stol" chip={`STOL ${last.table ?? "?"}`} kolo={koloLabel(last.kolo)} teams={[league.team_name, last.opponent ?? ""]}
            conferences={conferences.conferences.length ? [conferences.of(league.team_id), conferences.of(last.opponentId)] : null}
            big="Sljedeći stol" fade={fade} />
        ) : state === "bye" && last ? (
          <TableShape {...WORDS.bye} chip="STOL ?" kolo={koloLabel(last.kolo)} fade={fade} />
        ) : state === "joining" ? (
          // the night's next Kolo at the team's place (the league's Kola are counted out of those published tonight)
          <TableShape {...WORDS.joining} chip="STOL ?" kolo={`Kolo ${(evening?.kola ?? 0) + 1}`} fade={fade} />
        ) : (
          <TableShape {...WORDS.starting} chip="STOL ?" fade={fade} />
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
  if (state === "end") {
    const end = endCard(evening?.end ?? null, evening?.end?.rating_change, evening?.kola ?? 0);
    return (
      <NightCard title="Kraj večeri" name={league.league_name} team={league.team_name} teamId={league.team_id} pill={end.rating && <RatingPill {...end.rating} />} place={null} fade={fade}>
        <EndBox title={end.title} tiles={end.tiles} label="Dnevni poredak" href={`/league/${league.league_id}/daily-standings?date=${night}`} />
      </NightCard>
    );
  }

  const title = blueTitle("league", tonight);
  // the date only before the day (Sljedeća večer), "sri 14. 10.", with the time when no place row says it
  const when = row ? nightLabel(night) : nightTimeLabel(night, time);
  return (
    <NightCard title={title} date={tonight ? null : <DateChip text={when} href={`/raspored?league=${league.league_id}`} />} name={league.league_name} team={league.team_name} teamId={league.team_id} place={row} fade={fade}>
      {state === "invite" && <InviteBox path={`/league/${league.league_id}/standings`} what="ligu" title={league.league_name} text={`Liga ${league.league_name}: sljedeća večer ${nightLabel(night)}.`} />}
      {arrival && <ArrivalBox kind="league" state={state} opens={clockOf(arrival.opens)} closes={clockOf(arrival.start)} left={arrival.arrival != null && !arrival.arrival.here} pressed={pressed} onConfirm={() => send("confirm")} onJoin={() => send("join")} />}
      {error && <ErrorNote tone="dark">{error}</ErrorNote>}
    </NightCard>
  );
}

// Kraj večeri and Kraj turnira (canvas Plave kartice K02, K04): the team's own numbers in four tiles where the place's
// row was (Pobjede, Neriješeno, Porazi, Razlika), then a box with "Odigrano svih n kola" and the standings' button
// (Dnevni poredak, Poredak turnira). tiles: none when the standings couldn't be read
function EndBox({title, tiles, label, href}: {title: string; tiles: {label: string; value: string}[] | null; label: string; href: string}) {
  return (
    <>
      {tiles && (
        <Box component="ul" aria-label="Vaši rezultati" sx={{m: 0, p: 0, listStyle: "none", display: "flex", gap: "6px"}}>
          {tiles.map((t) => (
            <Box
              key={t.label}
              component="li"
              sx={{flex: 1, minWidth: 0, minHeight: 64, boxSizing: "border-box", p: "8px 2px", borderRadius: "14px", background: tint.creamOnNavy[16], display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "2px"}}
            >
              <Box component="span" sx={{fontFamily: font.display, fontSize: 24, fontWeight: 800, lineHeight: 1.05, fontVariantNumeric: "tabular-nums"}}>
                {t.value}
              </Box>
              <Box component="span" sx={{fontSize: 12, lineHeight: 1.3, color: color.cream, whiteSpace: "nowrap"}}>
                {t.label}
              </Box>
            </Box>
          ))}
        </Box>
      )}
      <CardBox label="Kraj" icon={<CheckCircleRoundedIcon aria-hidden />} title={title}>
        <Box component={TransitionLink} href={href} onClick={(e: React.MouseEvent) => e.stopPropagation()} sx={boxButtonSx}>
          <EmojiEventsRoundedIcon aria-hidden />
          {label}
        </Box>
      </CardBox>
    </>
  );
}

// The player's rating change over the day, in the team's row: the trend icon and "+14"
function RatingPill({text, tone}: {text: string; tone: "up" | "down" | "flat"}) {
  return (
    <Box component="span" role="img" aria-label={`Promjena rejtinga ${text}`} title="Promjena rejtinga" sx={{...pillSx, pl: "8px", fontVariantNumeric: "tabular-nums"}}>
      {tone === "up" ? <TrendingUpRoundedIcon aria-hidden /> : tone === "down" ? <TrendingDownRoundedIcon aria-hidden /> : <TrendingFlatRoundedIcon aria-hidden />}
      {text}
    </Box>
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
        // pressed, the empty circle by the title is ticked too, as the button's tick (canvas L07)
        <CardBox
          label="Potvrda dolaska"
          icon={soon ? <LockClockRoundedIcon aria-hidden /> : pressed === "confirm" ? <CheckCircleRoundedIcon aria-hidden /> : <RadioButtonUncheckedRoundedIcon aria-hidden />}
          title={soon ? `Potvrda dolaska od ${opens}` : `Potvrdite dolazak do ${closes}`}
        >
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
        <CardBox label="Potvrda dolaska" icon={away} title={left ? leftTitle : "Niste potvrdili dolazak"} text>
          <Line>
            {left
              ? `Zadnje kolo je već ${kind === "league" ? "krenulo" : "složeno"}, pa se više ne može uskočiti. Vidimo se sljedeći put!`
              : `${kind === "league" ? "Večeras" : "Danas"} ste propustili potvrdu, a zadnje kolo je već ${kind === "league" ? "krenulo" : "složeno"}. Vidimo se sljedeći put!`}
          </Line>
        </CardBox>
      );
    case "askAdmin":
      return (
        <CardBox label="Potvrda dolaska" icon={<CallRoundedIcon aria-hidden />} title="Javi se adminu" text>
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
  const teamId = results?.my_team_id ?? me.team_id;
  const last = results ? lastTournamentTable<KoloTable>(results.kolos, teamId, isByeTeam) : null;
  // Švicarac + playoff (FP1–FP4, DECISIONS 170): the team is done once the playoff is out and it has nothing left in it,
  // not after the Swiss Kolos; out of Glavna without a repasaž it has the card Ispali iz Glavne
  const stage = results?.stage ?? null;
  const glavnaRow = stage?.glavna.find((r) => r.team_id === teamId) ?? results?.standings.find((r) => r.team_id === teamId) ?? null;
  const dropped = stage ? droppedCard(stage, teamId, glavnaRow && {wins: glavnaRow.wins, point_difference: glavnaRow.point_difference}) : null;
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
    last: last && {kolo: last.kolo, bye: last.bye, final: stage && results ? stagedTeamDone(stage, results.kolos, teamId) : last.kolo >= t.rounds},
  });
  const {pressed, error, fade, act} = useCardAction(state, onChanged);
  // no Odlazimo in the playoff (§11 B1), nor out of Glavna (paying is the way back in)
  const leaveKind = stage?.playoff_started || (dropped && state !== "table") ? null : leaveUnder(state, tournamentCanLeave(mine, closed));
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

  // Kraj turnira: the team played its table of the last Kolo (a bye in it too) while others may still play
  if (state === "done") {
    const row = results?.standings.find((r) => r.team_id === (results.my_team_id ?? me.team_id)) ?? null;
    const record: EndRecord | null = row && {wins: row.wins, draws: row.draws, losses: row.losses, point_difference: row.point_difference};
    const end = endCard(record, results?.my_rating_change, t.rounds);
    if (stage && results) end.title = stagedEndTitle(stage, results.kolos, teamId);
    return (
      <NightCard
        title="Kraj turnira"
        chevron
        name={t.name}
        nameHref={tournamentHref(t.id)}
        team={me.team_name}
        teamId={me.team_id}
        pill={end.rating && <RatingPill {...end.rating} />}
        place={null}
        onOpen={() => router.push(tournamentHref(t.id))}
        fade={fade}
      >
        <EndBox title={end.title} tiles={end.tiles} label="Poredak turnira" href={`${tournamentHref(t.id)}/poredak`} />
      </NightCard>
    );
  }

  if (isTableShape(state)) {
    const published = results ? results.kolos.filter((k) => k.published).length : t.live_kolo ?? t.completed_kolos;
    const kolo = (k: number) => cardKolo(stage, k, t.rounds);
    // the open table's Kolo in words: "Kolo 5/9 · Glavna", "1/4 finala · do 2 pobjede"
    const openRow = openTable && results ? results.kolos.flatMap((k) => k.tables).find((x) => x.id === openTable.roundId) : null;
    const koloText = stage && openTable?.roundNumber ? stageTableLabel(stage, openTable.roundNumber, teamId, openRow?.playoff) : null;
    const next = stage && results ? stagedNext(stage, results.kolos, teamId, t.me?.plays_from ?? nextKoloOf(published, t.kolo_count)) : null;
    return (
      <>
        {state === "table" && openTable ? (
          <StartCard table={{...openTable, kolo: tableKolo(openTable, t.rounds)}} koloText={koloText} starting={game.starting} onStart={game.start} />
        ) : state === "excluded" ? (
          <TableShape label="Isključeni" chip={kolo(me.excluded?.kolo ?? Math.max(1, published)).toUpperCase()} title="Isključeni ste iz turnira" big="Isključeni" note={EXCLUDED_NOTE} fade={fade} />
        ) : dropped ? (
          // out of Glavna, not paid for Repasaž (FP3): the shape of Isključeni with the price
          <TableShape
            label="Ispali iz Glavne"
            chip={`KOLO ${dropped.after}`}
            title="Ispali ste iz Glavne"
            line={dropped.sub}
            note={
              <>
                Repasaž je <b>{dropped.fee}</b>. {dropped.note}
              </>
            }
            big="Ispali iz Glavne"
            fade={fade}
          />
        ) : state === "next" ? (
          // between a tournament's Kolos the card the user picked over 01 A's Sljedeći stol (29.11., DECISIONS 117): Turniri's
          // day card, "Turnir · čekanje stola" (STOL ?, Kolo n/ukupno, Protivnik nakon ždrijeba, Kolo n uskoro)
          <TodayCard t={t} next={next} />
        ) : state === "bye" && last ? (
          <TableShape {...WORDS.bye} chip="STOL ?" kolo={kolo(last.kolo)} fade={fade} />
        ) : state === "joining" ? (
          <TableShape {...WORDS.joining} chip="STOL ?" kolo={kolo(me.plays_from ?? nextKoloOf(published, t.rounds))} fade={fade} />
        ) : state === "waiting" ? (
          <TableShape {...WORDS.waiting} chip={kolo(nextKoloOf(published, t.rounds)).toUpperCase()} fade={fade} />
        ) : (
          <TableShape {...WORDS.starting} chip="STOL ?" fade={fade} />
        )}
        {leave}
        {game.error && <ErrorNote>{game.error}</ErrorNote>}
      </>
    );
  }

  const title = blueTitle("tournament", !beforeDay);
  const row = tournamentPlaceRow(t);
  const waiting = me.status === "WAITING";
  const {opens, closes} = dayTimes(t);
  return (
    <NightCard
      title={title}
      // the date only before the day (Sljedeći turnir)
      date={beforeDay ? <DateChip text={row ? nightLabel(t.date) : nightTimeLabel(t.date, t.start_time)} /> : null}
      chevron
      name={t.name}
      nameHref={tournamentHref(t.id)}
      team={me.team_name}
      teamId={me.team_id}
      pill={
        <Box component="span" sx={pillSx}>
          {waiting ? "Lista čekanja" : "Prijavljeni"}
        </Box>
      }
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

