"use client";

import type {BlokLineupView} from "@/app/_interfaces/blok";
import type {Pair} from "@/app/_lib/blok/rules";
import type {LineupTeam} from "@/app/_lib/service/round/lineup";
import {color, font, shadow, teamColor} from "@/app/_styles/tokens";
import {ActionBar, ErrorNote, PrimaryButton} from "@/app/_ui/sp";
import {TeamSlots} from "@/app/round/lineup/ui/TeamSlots";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import {Box} from "@mui/material";
import React, {useState} from "react";
import {SectionTitle} from "./Settings";

// Tko igra ovu partiju? (canvas BlokPoziv, note c4): the league's Tko igra ovu rundu? with two players a team, suggested
// from the serija's last partija (blokLineup), Promijeni for the team's other players, Neka bolji pobijedi and Započni
// igru at the bottom. The viewer's team is on top, in green.
export function BlokLineup({
  lineup,
  fromLastGame,
  busy,
  error,
  onStart,
}: {
  lineup: BlokLineupView;
  // the suggestion is the serija's last partija's (else the teams' first players)
  fromLastGame: boolean;
  busy: boolean;
  error: string | null;
  // two players a side, in the serija's side order
  onStart: (players: Pair<Pair<number>>) => void;
}) {
  const [selected, setSelected] = useState<Pair<number[]>>(() => [[...lineup.suggested[0]], [...lineup.suggested[1]]]);
  const [openSlot, setOpenSlot] = useState<string | null>(null);
  // drawn in the viewer's order (their team on top, green); `selected` stays in the serija's order
  const at = (shown: 0 | 1): 0 | 1 => (lineup.viewerSide === 1 ? shown : ((1 - shown) as 0 | 1));
  const teams: LineupTeam[] = ([0, 1] as const).map((shown) => {
    const s = lineup.sides[at(shown)];
    return {
      id: s.team.id,
      name: s.team.name,
      mine: shown === 0,
      members: s.players.map((p) => ({id: p.id, name: p.name, username: p.username, photo_url: p.photoUrl})),
      selected: selected[at(shown)],
      saved: [],
      needed: 2,
    };
  });
  const ready = selected.every((ids) => ids.length === 2) && new Set([...selected[0], ...selected[1]]).size === 4;

  return (
    <>
      <SectionTitle>Tko igra ovu partiju?</SectionTitle>
      <Box sx={{background: color.white, borderRadius: "22px", boxShadow: shadow.card, p: "14px 10px 8px", display: "flex", flexDirection: "column", gap: "6px"}}>
        {teams.map((t, i) => (
          <React.Fragment key={t.id}>
            {i === 1 && (
              <Box aria-hidden sx={{display: "flex", alignItems: "center", gap: "10px", p: "4px 6px", color: color.faint, fontFamily: font.display, fontSize: 15, fontWeight: 800, "&::before, &::after": {content: '""', flex: 1, height: "1px", background: color.line}}}>
                vs
              </Box>
            )}
            <Box component="h3" sx={{m: 0, p: "2px 6px", fontSize: 13, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: teamColor[i]}}>
              {t.name}
            </Box>
            <TeamSlots
              team={t}
              side={i}
              selected={t.selected}
              openSlot={openSlot}
              onToggle={setOpenSlot}
              onPick={(slot, playerId) => {
                setSelected((sel) => {
                  const next: Pair<number[]> = [[...sel[0]], [...sel[1]]];
                  next[at(i as 0 | 1)][slot] = playerId;
                  return next;
                });
                setOpenSlot(null);
              }}
              big={false}
            />
          </React.Fragment>
        ))}
      </Box>
      <Box component="p" sx={{m: 0, px: "4px", fontSize: 13.5, lineHeight: 1.45, color: color.ink2}}>
        {fromLastGame ? "Predloženi su igrači iz zadnje partije ove serije." : "Predloženi su prvi igrači obje ekipe."} Partija ne ulazi u rejting.
      </Box>
      <ActionBar note={<Box component="span" sx={{fontFamily: font.display, fontWeight: 700}}>Neka bolji pobijedi</Box>}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <PrimaryButton disabled={!ready} loading={busy} onClick={() => onStart([[selected[0][0], selected[0][1]], [selected[1][0], selected[1][1]]])} sx={{"& > span": {display: "flex", alignItems: "center", gap: "8px"}}}>
          Započni igru
          {!busy && <PlayArrowRoundedIcon />}
        </PrimaryButton>
      </ActionBar>
    </>
  );
}
