"use client";

import {shareLink} from "@/app/burza/ui/BurzaParts";
import {teamInitial} from "@/app/_lib/ui/profiles";
import {formatChange} from "@/app/_lib/ui/ratings";
import {GameTable, GamesGroup, groupLine, Hero, OverviewIcon, OverviewRow, recordLabel} from "@/app/_lib/ui/zavrseno";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {NatDateTile} from "@/app/_ui/natjecanja/NatjecanjaList";
import {buttonBase, Card, eyebrowSx, IconCircleButton, InitialsAvatar} from "@/app/_ui/sp";
import {PhoneRoundTables} from "@/app/league/[leagueId]/daily-standings/ui/RoundTables";
import BarChartRoundedIcon from "@mui/icons-material/BarChartRounded";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import EmojiEventsOutlinedIcon from "@mui/icons-material/EmojiEventsOutlined";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import EventNoteOutlinedIcon from "@mui/icons-material/EventNoteOutlined";
import FormatListNumberedRoundedIcon from "@mui/icons-material/FormatListNumberedRounded";
import GridViewOutlinedIcon from "@mui/icons-material/GridViewOutlined";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import MilitaryTechOutlinedIcon from "@mui/icons-material/MilitaryTechOutlined";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import ShareRoundedIcon from "@mui/icons-material/ShareRounded";
import StyleOutlinedIcon from "@mui/icons-material/StyleOutlined";
import TrendingDownRoundedIcon from "@mui/icons-material/TrendingDownRounded";
import TrendingFlatRoundedIcon from "@mui/icons-material/TrendingFlatRounded";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import {Box} from "@mui/material";
import React, {useState} from "react";

// Završeno natjecanje (canvas NZ T1–T2, L1–L4 and MP1–MP2; DECISIONS 176): the parts of the start screen of a finished
// tournament or a played league night, and of Moje partije.

// Podijeli beside Početna in the top row (the canvas has it in Početna's place; the app's top row keeps Home, as every
// player page, and takes Podijeli on its right as PageBar allows). The link goes to the system's share sheet, or is
// copied where there is none; notice says so.
export function useShare(title: string, text: string): {button: React.ReactNode; notice: string | null} {
  const [notice, setNotice] = useState<string | null>(null);
  const share = async () => {
    const outcome = await shareLink(window.location.href, title, text);
    setNotice(outcome === "copied" ? "Poveznica je kopirana." : null);
  };
  return {
    button: (
      <IconCircleButton label="Podijeli" size={44} onClick={share} sx={{"& svg": {fontSize: 22}}}>
        <ShareRoundedIcon />
      </IconCircleButton>
    ),
    notice,
  };
}

// the rating change in the team's row: the trend arrow and "+14"
function RatingPill({change}: {change: number}) {
  const Icon = change > 0 ? TrendingUpRoundedIcon : change < 0 ? TrendingDownRoundedIcon : TrendingFlatRoundedIcon;
  const text = formatChange(change);
  return (
    <Box component="span" role="img" aria-label={`Promjena rejtinga ${text}`} sx={{ml: "auto", height: 24, flex: "none", display: "flex", alignItems: "center", gap: "4px", px: "10px", borderRadius: "12px", background: color.cream, color: color.navy, fontSize: 12, fontWeight: 700, fontVariantNumeric: "tabular-nums", "& svg": {fontSize: 14}}}>
      <Icon aria-hidden />
      {text}
    </Box>
  );
}

const tileSx = {flex: 1, minWidth: 0, p: "10px 12px", borderRadius: "14px", background: tint.creamOnNavy[16], display: "flex", flexDirection: "column", gap: "4px"} as const;

function Tiles({tiles}: {tiles: {value: string; label: string}[]}) {
  return (
    <Box component="ul" aria-label="Rezultati" sx={{m: 0, p: 0, listStyle: "none", display: "flex", gap: "8px"}}>
      {tiles.map((t) => (
        <Box key={t.label} component="li" sx={tileSx}>
          <Box component="span" sx={{fontFamily: font.display, fontSize: 24, fontWeight: 800, lineHeight: 1, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap"}}>
            {t.value}
          </Box>
          <Box component="span" sx={{fontSize: 12, color: color.cream}}>
            {t.label}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

// The navy card on top (T1, T2, L1, L2). title: "Vaš turnir", "Vaša večer"; winnerTitle: "Pobjednik", "Pobjednik večeri";
// meta: the date and the place (or the night) at the right of the title row; tiles: the mine card's (P-N-I or pobjede /
// poraz, razlika, and on a league night the season place); points: the winner's and podium's figure (wins on a
// tournament, "4-0-1" on a league night); footer: the line at the bottom ("Pobjednik: Žabe", "ukupno vodi Kumovi").
export function OverviewHero({
  hero,
  title,
  winnerTitle,
  meta,
  tiles,
  podiumFigure,
  footer,
}: {
  hero: Hero;
  title: string;
  winnerTitle: string;
  meta: string;
  tiles: {value: string; label: string}[];
  podiumFigure: (p: {record: {wins: number; draws: number; losses: number}; diff: number; points: number}) => string;
  footer: React.ReactNode;
}) {
  const head = (text: string) => (
    <Box sx={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", minHeight: 24}}>
      <Box component="h2" sx={{m: 0, ...eyebrowSx, color: color.cream, whiteSpace: "nowrap"}}>
        {text}
      </Box>
      <Box component="span" sx={{fontSize: 12.5, fontWeight: 600, color: color.cream, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>
        {meta}
      </Box>
    </Box>
  );
  const foot = footer ? (
    <Box component="p" sx={{m: 0, fontSize: 14, lineHeight: 1.4, color: color.cream, "& strong": {color: color.white}}}>
      {footer}
    </Box>
  ) : null;
  return (
    <Box component="section" aria-label={hero.kind === "mine" ? title : winnerTitle} sx={{flex: "none", borderRadius: "24px", background: color.navy, color: color.white, p: "18px", display: "flex", flexDirection: "column", gap: "14px", boxShadow: shadow.hero}}>
      {hero.kind === "mine" ? (
        <>
          {head(title)}
          <Box sx={{display: "flex", alignItems: "baseline", gap: "10px"}}>
            <Box component="span" sx={{fontFamily: font.display, fontSize: 40, fontWeight: 800, lineHeight: 1}}>
              {hero.place}. mjesto
            </Box>
            <Box component="span" sx={{fontSize: 15, color: color.cream}}>
              od {hero.of}
            </Box>
          </Box>
          <Box sx={{display: "flex", alignItems: "center", gap: "8px", minWidth: 0}}>
            <InitialsAvatar name={hero.team} letters={teamInitial(hero.team)} src={hero.photo} size={30} sx={{fontSize: 11}} />
            <Box component="strong" sx={{fontSize: 16, fontWeight: 700, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"}}>
              {hero.team}
            </Box>
            {hero.rating != null && <RatingPill change={hero.rating} />}
          </Box>
          <Tiles tiles={tiles} />
          {foot}
        </>
      ) : (
        <>
          {head(winnerTitle)}
          <Box sx={{display: "flex", alignItems: "center", gap: "14px", minWidth: 0}}>
            <Box component="span" aria-hidden sx={{flex: "none", width: 52, height: 52, borderRadius: "16px", background: color.cream, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 28}}}>
              <EmojiEventsRoundedIcon />
            </Box>
            <Box sx={{minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
              <Box component="span" sx={{fontFamily: font.display, fontSize: 30, fontWeight: 800, lineHeight: 1.05, overflowWrap: "anywhere"}}>
                {hero.winner.team}
              </Box>
              <Box component="span" sx={{fontSize: 14, color: color.cream}}>
                {[hero.winner.players.join(" & ") || null, podiumFigure(hero.winner)].filter(Boolean).join(" · ")}
              </Box>
            </Box>
          </Box>
          {hero.podium.length > 0 && (
            <Box component="ol" aria-label="Drugo i treće mjesto" sx={{m: 0, p: 0, listStyle: "none", borderRadius: "14px", background: tint.creamOnNavy[10], overflow: "hidden"}}>
              {hero.podium.map((p) => (
                <Box key={p.place} component="li" sx={{display: "flex", alignItems: "center", gap: "12px", p: "10px 12px", "& + &": {borderTop: `1px solid ${tint.creamOnNavy[12]}`}}}>
                  <Box component="span" sx={{fontFamily: font.display, fontSize: 16, fontWeight: 800, color: color.cream, width: 22}}>
                    {p.place}.
                  </Box>
                  <Box component="span" sx={{flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"}}>
                    {p.team}
                  </Box>
                  <Box component="span" sx={{fontSize: 13, color: color.cream, fontVariantNumeric: "tabular-nums"}}>
                    {podiumFigure(p)}
                  </Box>
                </Box>
              ))}
            </Box>
          )}
          {foot}
        </>
      )}
    </Box>
  );
}

const ICONS: Record<OverviewIcon, React.ReactNode> = {
  cup: <EmojiEventsOutlinedIcon />,
  list: <FormatListNumberedRoundedIcon />,
  grid: <GridViewOutlinedIcon />,
  night: <EventNoteOutlinedIcon />,
  stats: <BarChartRoundedIcon />,
  cards: <StyleOutlinedIcon />,
  teams: <GroupsOutlinedIcon />,
  place: <PlaceOutlinedIcon />,
  calendar: <CalendarMonthOutlinedIcon />,
};

// The white card of rows under the navy card (as Zajednica's): a cream tile with the icon, the name and a grey line, the
// chevron. Statistika is off for now (the user, 17.12.): greyed, USKORO, it opens nothing.
export function OverviewList({label, rows}: {label: string; rows: OverviewRow[]}) {
  return (
    <>
      <Box component="h2" sx={{m: 0, px: "4px", pt: "4px", ...eyebrowSx, color: color.muted}}>
        {label}
      </Box>
      <Card component="nav" aria-label={label} sx={{p: 0, overflow: "hidden"}}>
        {rows.map((r) => {
          const inner = (
            <>
              <Box component="span" aria-hidden sx={{width: 40, height: 40, flex: "none", borderRadius: "12px", background: color.cream, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", opacity: r.soon ? 0.45 : 1, "& svg": {fontSize: 22}}}>
                {ICONS[r.icon]}
              </Box>
              <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
                <Box component="strong" sx={{fontSize: 15, fontWeight: 700, color: r.soon ? color.faint : color.ink}}>
                  {r.title}
                </Box>
                <Box component="span" sx={{fontSize: 13, color: r.soon ? color.faint : color.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>
                  {r.sub}
                </Box>
              </Box>
              {r.soon ? (
                <Box component="span" sx={{flex: "none", fontSize: 10.5, fontWeight: 800, letterSpacing: ".04em", p: "3px 7px", borderRadius: "8px", background: color.lineFill, color: color.muted}}>
                  USKORO
                </Box>
              ) : (
                r.href && <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 22, color: color.faint}} />
              )}
            </>
          );
          const sx = {display: "flex", alignItems: "center", gap: "12px", p: "11px 16px", textAlign: "left", textDecoration: "none", color: color.ink, borderTop: `1px solid ${tint.navy[8]}`, "&:first-of-type": {borderTop: "none"}} as const;
          if (!r.href)
            return (
              <Box key={r.key} aria-disabled={r.soon ? "true" : undefined} sx={sx}>
                {inner}
              </Box>
            );
          if (r.external)
            return (
              <Box key={r.key} component="a" href={r.href} target="_blank" rel="noopener noreferrer" sx={{...buttonBase, ...sx}}>
                {inner}
              </Box>
            );
          return (
            <Box key={r.key} component={TransitionLink} href={r.href} sx={{...buttonBase, ...sx}}>
              {inner}
            </Box>
          );
        })}
      </Card>
    </>
  );
}

// "Ivan & Marko": the team's players as the cards write them
export const playersLine = (players: string[]) => players.join(" & ");

export const recordTile = (r: {wins: number; draws: number; losses: number}) => ({value: recordLabel(r), label: "P · N · I"});

// ---------- Moje partije ----------

const OUTCOME = {
  pobjeda: {text: "POBJEDA", bg: tint.green[13], fg: color.green},
  poraz: {text: "PORAZ", bg: tint.red[12], fg: color.red},
  nerijeseno: {text: "NERIJEŠENO", bg: color.lineFill, fg: color.muted},
} as const;

function OutcomeMark({t}: {t: GameTable}) {
  const o = OUTCOME[t.outcome];
  return (
    <Box component="span" sx={{height: 20, px: "7px", borderRadius: "10px", background: o.bg, color: o.fg, fontSize: 11, fontWeight: 800, letterSpacing: ".04em", display: "inline-flex", alignItems: "center"}}>
      {o.text}
    </Box>
  );
}

// The three tiles over a whole league season (MP1): partije, P-N-I, razlika
export function SeasonTiles({games, record, diff}: {games: number; record: {wins: number; draws: number; losses: number}; diff: number}) {
  const tiles = [
    {value: String(games), label: "partija"},
    {value: recordLabel(record), label: "P · N · I"},
    {value: formatChange(diff), label: "razlika"},
  ];
  return (
    <Box component="ul" aria-label="Sezona" sx={{m: 0, p: 0, listStyle: "none", display: "flex", gap: "8px"}}>
      {tiles.map((t) => (
        <Card key={t.label} component="li" sx={{flex: 1, minWidth: 0, p: "10px 12px", borderRadius: "16px", display: "flex", flexDirection: "column", gap: "3px"}}>
          <Box component="span" sx={{fontFamily: font.display, fontSize: 22, fontWeight: 800, lineHeight: 1, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap"}}>
            {t.value}
          </Box>
          <Box component="span" sx={{fontSize: 12, color: color.muted}}>
            {t.label}
          </Box>
        </Card>
      ))}
    </Box>
  );
}

// One night (or the tournament) of Moje partije: the date tile (green for a league night, navy for a tournament), "7.
// okupljanje" and its place · kola, the team's place that night and P-N-I · razlika, then its tables as the app's table
// cards with "Kolo 2 · Stol 4" and the outcome. A table opens its Pregled stola.
export function GamesGroupView({group, league, tableHref}: {group: GamesGroup; league: boolean; tableHref: (t: GameTable) => string}) {
  const byId = new Map(group.tables.map((t) => [t.id, t]));
  return (
    <Box component="section" aria-label={group.title} sx={{display: "flex", flexDirection: "column", gap: "10px"}}>
      <Box sx={{display: "flex", alignItems: "center", gap: "12px", p: "8px 4px 0"}}>
        <NatDateTile date={group.date} league={league} />
        <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "3px"}}>
          <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 20, fontWeight: 800, letterSpacing: "-.01em", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"}}>
            {group.title}
          </Box>
          {group.sub && (
            <Box component="span" sx={{fontSize: 13, color: color.muted}}>
              {group.sub}
            </Box>
          )}
        </Box>
        <Box sx={{flex: "none", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "3px"}}>
          {group.place != null && (
            <Box component="span" aria-label={`Vaše mjesto: ${group.place}.`} sx={{height: 26, pl: "8px", pr: "10px", borderRadius: "13px", background: color.white, color: color.navy, boxShadow: `inset 0 0 0 1.5px ${color.navy}`, display: "flex", alignItems: "center", gap: "4px", fontSize: 13, fontWeight: 700, "& svg": {fontSize: 16}}}>
              <MilitaryTechOutlinedIcon aria-hidden />
              {group.place}.
            </Box>
          )}
          <Box component="span" sx={{fontSize: 12.5, fontWeight: 600, color: color.muted, fontVariantNumeric: "tabular-nums"}}>
            {groupLine(group)}
          </Box>
        </Box>
      </Box>
      <PhoneRoundTables
        title={group.title}
        heading={false}
        rows={group.tables}
        tableTarget={(t) => ({href: tableHref(byId.get(t.id) as GameTable)})}
        teamHref={(id) => `/teams/${id}`}
        caption={(t) => `Kolo ${(byId.get(t.id) as GameTable).kolo} · Stol ${t.table}`}
        badge={(t) => <OutcomeMark t={byId.get(t.id) as GameTable} />}
      />
    </Box>
  );
}
