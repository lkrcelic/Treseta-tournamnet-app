"use client";

// Kolo preko cijelog ekrana for Švicarac + playoff (canvas Format turnira FD7–FD9, DECISIONS 171): the Kolo's tables in
// Glavna's and Repasaž's columns, the standings turning every 10 s (Glavna with its drop line, then Repasaž with the
// playoff's line, a long one in pages), and a playoff round as the playoff's tree. What is shown comes from
// _lib/ui/tournamentScreen.ts; here only the layout.
import useElementHeight from "@/app/_hooks/useElementHeight";
import type {AdminTournament, KoloView} from "@/app/_interfaces/tournament";
import type {TableRow} from "@/app/_lib/ui/tables";
import {count, NOUN} from "@/app/_lib/ui/text";
import {bracketStateLabel, playoffBracket, SCREEN_TURN_MS, screenPageAt, screenPageRows, screenPages, screenPick, type BracketMatch, type BracketRound, type BracketSide, type ScreenPool} from "@/app/_lib/ui/tournamentScreen";
import {color, font, tint} from "@/app/_styles/tokens";
import {Card, EmptyState, InitialsAvatar, LiveDot, StandingsGrid} from "@/app/_ui/sp";
import {DesktopTableRow} from "@/app/league/[leagueId]/daily-standings/ui/RoundTables";
import AutorenewRoundedIcon from "@mui/icons-material/AutorenewRounded";
import {Box} from "@mui/material";
import React, {useEffect, useMemo, useState} from "react";

const card = {minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden", borderRadius: "24px"} as const;
const eyebrow = {fontSize: 13, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted} as const;

// ---------- the tables in two columns (FD7) ----------

export function KoloColumns({kolo, columns}: {kolo: number; columns: {glavna: TableRow[]; repasaz: TableRow[]}}) {
  return (
    <Card component="section" aria-label={`Kolo ${kolo}`} sx={{...card, display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)"}}>
      {(["glavna", "repasaz"] as const).map((pool) => {
        const rows = columns[pool];
        const title = pool === "glavna" ? "Glavna" : "Repasaž";
        return (
          <Box key={pool} component="section" aria-label={title} sx={{minHeight: 0, display: "flex", flexDirection: "column", ...(pool === "glavna" && {borderRight: `1px solid ${color.divider}`})}}>
            <Box component="h3" sx={{m: 0, flex: "none", p: "14px 20px 10px", ...eyebrow}}>
              {title} · {count(rows.length, NOUN.stol)}
            </Box>
            <Box component="ul" aria-label={`${title}: ${count(rows.length, NOUN.stol)}`} sx={{listStyle: "none", m: 0, p: 0, flex: 1, minHeight: 0, overflowY: "auto"}}>
              {/* half the tables' card each: the dense row leaves the names their room */}
              {rows.map((row) => (
                <DesktopTableRow key={row.id} t={row} dense />
              ))}
            </Box>
          </Box>
        );
      })}
    </Card>
  );
}

// ---------- the standings turning (FD7, FD8) ----------

// StandingsGrid dense: its head and a row
const HEAD = 34;
const ROW = 46;

export function ScreenStandings({t}: {t: AdminTournament}) {
  const stage = t.results.stage!;
  const [areaRef, areaHeight] = useElementHeight<HTMLDivElement>();
  const fit = areaHeight == null ? 12 : Math.max(4, Math.floor((areaHeight - HEAD) / ROW));
  const pages = useMemo(() => screenPages(stage, fit), [stage, fit]);
  // when the turning (re)started, and the clock it is read by: the page changes on the 10 s, the bar moves by itself
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (pages.length <= 1) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [pages.length]);
  const {index} = screenPageAt(pages.length, now - startedAt);
  const page = pages[Math.min(index, pages.length - 1)];
  const pools = pages.filter((p) => p.page === 1);
  // a pill picked: its standings now, and the turning goes on from there
  const pick = (pool: ScreenPool) => {
    const at = Date.now();
    setNow(at);
    setStartedAt(screenPick(pages, pool, at));
  };
  const rows = screenPageRows(page);
  const caption = `Poredak turnira ${t.name} · ${page.title}${page.pages > 1 ? `, ${page.page}. dio` : ""}`;
  return (
    <Card component="section" aria-label="Poredak" sx={card}>
      <Box sx={{flex: "none", display: "flex", alignItems: "center", gap: "10px", p: "14px 16px 12px 20px"}}>
        <Box component="h3" sx={{m: 0, fontFamily: font.display, fontSize: 24, fontWeight: 800}}>
          {page.title}
        </Box>
        <Box component="span" sx={{flex: 1, minWidth: 0, fontSize: 14, color: color.ink2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>
          {t.completed_kolos === 0 ? "Prije prvog kola" : `Nakon ${t.completed_kolos} od ${t.kolo_count} kola`}
          {page.pages > 1 ? ` · ${page.page}/${page.pages}` : ""}
        </Box>
        {pages.length > 1 && (
          <Box component="span" aria-label="Izmjenjuje se svakih 10 sekundi" sx={{flex: "none", display: "flex", alignItems: "center", gap: "3px", fontSize: 13, color: color.muted, "& svg": {fontSize: 16}}}>
            <AutorenewRoundedIcon aria-hidden />
            10 s
          </Box>
        )}
        {pools.length > 1 && (
          <Box role="tablist" aria-label="Poredak na ekranu" sx={{flex: "none", display: "flex", gap: "4px", p: "4px", borderRadius: "14px", background: color.lineFill}}>
            {pools.map((p) => {
              const on = p.pool === page.pool;
              return (
                <Box
                  key={p.pool}
                  component="button"
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => pick(p.pool)}
                  sx={{
                    position: "relative",
                    overflow: "hidden",
                    border: 0,
                    cursor: "pointer",
                    height: 34,
                    px: "14px",
                    borderRadius: "10px",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    font: "inherit",
                    fontSize: 15,
                    fontWeight: 700,
                    background: on ? color.navy : "transparent",
                    color: on ? color.cream : color.ink,
                  }}
                >
                  {p.title}
                  <Box component="span" sx={{fontSize: 12, opacity: 0.75}}>
                    {p.total}
                  </Box>
                  {/* how much of the 10 s is left: restarts with every page */}
                  {on && pages.length > 1 && (
                    <Box
                      key={`${index}-${startedAt}`}
                      component="span"
                      aria-hidden
                      sx={{
                        position: "absolute",
                        left: 10,
                        bottom: 4,
                        height: 3,
                        borderRadius: 2,
                        background: color.cream,
                        width: "calc(100% - 20px)",
                        transformOrigin: "0 50%",
                        animation: `screen-turn ${SCREEN_TURN_MS}ms linear forwards`,
                        "@keyframes screen-turn": {from: {transform: "scaleX(0)"}, to: {transform: "scaleX(1)"}},
                      }}
                    />
                  )}
                </Box>
              );
            })}
          </Box>
        )}
      </Box>
      <Box ref={areaRef} role="tabpanel" aria-label={page.title} sx={{flex: 1, minHeight: 0, overflow: "hidden"}}>
        {rows.length === 0 ? (
          <EmptyState>Poredak će biti ovdje kad počne prvo kolo.</EmptyState>
        ) : (
          <StandingsGrid rows={rows} dense columns={rows.some((r) => r.draws > 0) ? ["wins", "draws", "losses"] : ["wins", "losses"]} caption={caption} lines={page.lines} />
        )}
      </Box>
    </Card>
  );
}

// ---------- the playoff's tree (FD9) ----------

const GAP = 44;
const SLOT_W = 26;

export function PlayoffTree({stage, kolos}: {stage: NonNullable<AdminTournament["results"]["stage"]>; kolos: KoloView[]}) {
  const rounds = playoffBracket(stage, kolos);
  return (
    <Box component="section" aria-label="Playoff" sx={{flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: "14px", p: "0 24px 24px"}}>
      <Box sx={{flex: "none", display: "grid", gridTemplateColumns: `repeat(${rounds.length}, minmax(0,1fr))`, columnGap: `${GAP}px`}}>
        {rounds.map((r) => (
          <RoundHead key={r.kolo} name={r.name} games={r.games} state={r.state} />
        ))}
      </Box>
      <Box sx={{flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: `repeat(${rounds.length}, minmax(0,1fr))`, columnGap: `${GAP}px`}}>
        {rounds.map((r, i) => (
          <RoundColumn key={r.kolo} round={r} first={i === 0} last={i === rounds.length - 1} />
        ))}
      </Box>
    </Box>
  );
}

function RoundHead({name, games, state}: {name: string; games: string; state: BracketRound["state"]}) {
  const chip = state === "live" ? {background: tint.red[10], color: color.red} : state === "played" ? {background: tint.green[13], color: color.green} : {background: color.lineFill, color: color.muted};
  return (
    <Box sx={{display: "flex", alignItems: "baseline", gap: "10px", minWidth: 0}}>
      <Box component="h3" sx={{m: 0, fontFamily: font.display, fontSize: 22, fontWeight: 800, whiteSpace: "nowrap"}}>
        {name}
      </Box>
      <Box component="span" sx={{flex: 1, minWidth: 0, fontSize: 13, color: color.ink2, whiteSpace: "nowrap"}}>
        {games}
      </Box>
      <Box component="span" sx={{flex: "none", alignSelf: "center", display: "flex", alignItems: "center", gap: "5px", height: 24, px: "9px", borderRadius: "8px", fontSize: 12.5, fontWeight: 700, ...chip}}>
        {state === "live" && <LiveDot size={6} />}
        {bracketStateLabel[state]}
      </Box>
    </Box>
  );
}

// A round's matches top to bottom, each in an equal share of the height so a match sits level with the two it comes
// from; the lines join each pair to the next round's match. The final's round has the match for 3rd place under it.
function RoundColumn({round, first, last}: {round: BracketRound; first: boolean; last: boolean}) {
  const pairs: BracketMatch[][] = [];
  for (let i = 0; i < round.matches.length; i += 2) pairs.push(round.matches.slice(i, i + 2));
  return (
    <Box component="ul" aria-label={round.name} sx={{listStyle: "none", m: 0, p: 0, minHeight: 0, display: "flex", flexDirection: "column", position: "relative"}}>
      {pairs.map((pair, i) => (
        <Box
          key={i}
          component="li"
          sx={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            position: "relative",
            // the pair's bracket to the next round: from the middle of one match to the middle of the other
            ...(!last &&
              pair.length === 2 && {
                "&::after": {content: '""', position: "absolute", right: -GAP / 2, width: GAP / 2, top: "25%", bottom: "25%", border: `1.5px solid ${color.divider}`, borderLeft: 0, borderRadius: "0 6px 6px 0"},
              }),
          }}
        >
          {pair.map((m) => (
            <Box key={m.slot} sx={{flex: 1, minHeight: 0, display: "flex", alignItems: "center", position: "relative"}}>
              <MatchCard match={m} name={round.name} joined={!first} />
            </Box>
          ))}
        </Box>
      ))}
      {round.third && (
        <Box component="li" sx={{position: "absolute", left: 0, right: 0, top: "calc(50% + 96px)", display: "flex", flexDirection: "column", gap: "8px"}}>
          <Box sx={{display: "flex", alignItems: "baseline", gap: "10px"}}>
            <Box component="h3" sx={{m: 0, fontFamily: font.display, fontSize: 18, fontWeight: 800}}>
              Za 3. mjesto
            </Box>
            <Box component="span" sx={{fontSize: 13, color: color.ink2}}>
              {round.third_games}
            </Box>
          </Box>
          <MatchCard match={round.third} name="Za 3. mjesto" joined={false} />
        </Box>
      )}
    </Box>
  );
}

const sideText = (s: BracketSide) => `${s.name}${s.wins != null ? ` ${s.wins}` : ""}`;

function MatchCard({match, name, joined}: {match: BracketMatch; name: string; joined: boolean}) {
  const live = match.state === "live";
  const waiting = match.state === "waiting";
  const label = `${name} · stol ${match.slot}: ${sideText(match.top)}, ${sideText(match.bottom)}${live ? ", uživo" : match.state === "played" ? ", završeno" : ""}`;
  return (
    <Box aria-label={label} role="group" sx={{flex: 1, minWidth: 0, display: "flex", alignItems: "center", position: "relative", ...(joined && {"&::before": {content: '""', position: "absolute", left: -GAP / 2, width: GAP / 2, top: "50%", borderTop: `1.5px solid ${color.divider}`}})}}>
      <Box sx={{flex: "none", width: SLOT_W, display: "flex", flexDirection: "column", alignItems: "center", gap: "4px", fontSize: 13, fontWeight: 700, color: color.ink2}}>
        {match.slot}
        {live && <LiveDot size={6} />}
      </Box>
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          borderRadius: "14px",
          overflow: "hidden",
          background: waiting ? "transparent" : color.white,
          border: live ? `2px solid ${color.red}` : waiting ? `1.5px dashed ${color.divider}` : "1.5px solid transparent",
        }}
      >
        <SideRow side={match.top} waiting={waiting} />
        <Box sx={{height: "1px", background: color.divider, mx: "12px"}} />
        <SideRow side={match.bottom} waiting={waiting} />
      </Box>
    </Box>
  );
}

function SideRow({side, waiting}: {side: BracketSide; waiting: boolean}) {
  return (
    <Box sx={{height: 36, display: "flex", alignItems: "center", gap: "10px", px: "12px"}}>
      {side.team_id != null && side.team_id > 0 && <InitialsAvatar name={side.name} size={24} />}
      <Box component="span" sx={{flex: 1, minWidth: 0, fontSize: 16, fontWeight: side.won ? 800 : 500, color: waiting && !side.known ? color.muted : color.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>
        {side.name}
      </Box>
      {side.points != null && (
        <Box component="span" sx={{flex: "none", fontSize: 13, fontWeight: 600, color: color.ink2, fontVariantNumeric: "tabular-nums"}}>
          {side.points}
        </Box>
      )}
      {side.wins != null && (
        <Box component="span" sx={{flex: "none", minWidth: 16, textAlign: "right", fontFamily: font.display, fontSize: 20, fontWeight: 800, fontVariantNumeric: "tabular-nums"}}>
          {side.wins}
        </Box>
      )}
    </Box>
  );
}
