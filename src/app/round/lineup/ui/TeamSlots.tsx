"use client";

import type {LineupMember, LineupTeam} from "@/app/_lib/service/round/lineup";
import {color, teamColor, tint} from "@/app/_styles/tokens";
import {buttonBase, InitialsAvatar} from "@/app/_ui/sp";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import {Box} from "@mui/material";
import React from "react";

// Tko igra's seats (Claude Design 7c "Lineup card"): moved here from the round's lineup page unchanged, so Trešeta blok's
// Tko igra ovu partiju? (canvas BlokPoziv, the same screen as the league's) uses them too.

// the slot's background while it is open, per side (viewer's team green, opponent red)
const TINT = [tint.green[9], tint.red[8]] as const;

// A team's two seats; each opens a list of the teammates who aren't playing, and picking one takes the seat
export function TeamSlots({
  team,
  side,
  selected,
  openSlot,
  onToggle,
  onPick,
  big,
}: {
  team: LineupTeam;
  side: number;
  selected: number[];
  openSlot: string | null;
  onToggle: (key: string | null) => void;
  onPick: (slot: number, playerId: number) => void;
  big: boolean;
}) {
  const byId = new Map(team.members.map((m) => [m.id, m]));
  if (team.needed === 0) {
    return <Box sx={{p: "8px 16px 12px", fontSize: 14, color: color.muted}}>Tim nema igrača.</Box>;
  }
  return (
    <Box component="ul" sx={{listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: big ? 0 : "8px", pb: big ? 0 : "4px"}}>
      {selected.map((playerId, s) => {
        const player = byId.get(playerId);
        const key = `${team.id}-${s}`;
        const open = openSlot === key;
        const others = team.members.filter((m) => !selected.includes(m.id));
        const listId = `lineup-${key}`;
        return (
          <Box component="li" key={key} sx={{display: "flex", flexDirection: "column", borderRadius: "16px", background: open ? TINT[side] : "transparent", transition: "background 160ms ease"}}>
            <Box
              component="button"
              type="button"
              onClick={() => onToggle(open ? null : key)}
              aria-expanded={open}
              aria-controls={listId}
              sx={{
                ...buttonBase,
                minHeight: big ? 64 : 60,
                display: "flex",
                alignItems: "center",
                gap: big ? "14px" : "12px",
                p: big ? "10px 10px 10px 12px" : "8px 8px 8px 10px",
                borderRadius: "16px",
                textAlign: "left",
                "&:hover": big ? {background: tint.navy[4]} : undefined,
              }}
            >
              <Avatar player={player} side={side} size={big ? 42 : 38} />
              <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "1px"}}>
                <Box component="span" sx={{fontSize: big ? 17 : 16, fontWeight: 600, color: color.ink, lineHeight: 1.25, textWrap: "pretty"}}>
                  {player?.name ?? "—"}
                </Box>
                {player && (
                  <Box component="span" sx={{fontSize: big ? 13.5 : 13, color: color.muted}}>
                    @{player.username}
                  </Box>
                )}
              </Box>
              <Box
                component="span"
                sx={{height: big ? 38 : 36, flex: "none", display: "flex", alignItems: "center", gap: "2px", pl: big ? "12px" : "10px", pr: big ? "8px" : "6px", borderRadius: "19px", background: color.paper, color: color.navy, fontSize: big ? 14 : 13, fontWeight: 600, "& svg": {fontSize: 20}}}
              >
                Promijeni
                {open ? <ExpandLessRoundedIcon /> : <ExpandMoreRoundedIcon />}
              </Box>
            </Box>
            {open && (
              <Box id={listId} role="list" aria-label="Zamijeni igrača" sx={{display: "flex", flexDirection: "column", p: big ? "0 10px 10px 68px" : "0 8px 8px 60px"}}>
                {others.length > 0 ? (
                  others.map((m) => (
                    <Box
                      role="listitem"
                      component="button"
                      type="button"
                      key={m.id}
                      onClick={() => onPick(s, m.id)}
                      sx={{...buttonBase, minHeight: 48, display: "flex", alignItems: "center", p: big ? "6px 10px" : "6px 8px", borderTop: `1px solid ${color.line}`, fontSize: big ? 15.5 : 15, fontWeight: 500, color: color.ink, textAlign: "left", lineHeight: 1.25, "&:hover": big ? {background: tint.navy[4]} : undefined}}
                    >
                      {m.name}
                    </Box>
                  ))
                ) : (
                  <Box sx={{p: "10px", fontSize: 14, color: color.muted, borderTop: `1px solid ${color.line}`}}>Nema drugih igrača u timu.</Box>
                )}
              </Box>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

// The picked player's photo, or their initials on the team's colour
function Avatar({player, side, size}: {player?: LineupMember; side: number; size: number}) {
  return (
    <InitialsAvatar
      name={player?.name ?? ""}
      src={player?.photo_url}
      size={size}
      sx={{background: teamColor[side], color: color.white, fontFamily: "inherit", fontSize: size >= 42 ? 15 : 14, fontWeight: 700}}
    />
  );
}
