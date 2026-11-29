"use client";

import {BurzaPost} from "@/app/_interfaces/burza";
import {gatheringLabel, isSafeUrl, NightLocation} from "@/app/_lib/nights";
import {adCount, namesAndMore, teamsAsking, teamsLooking} from "@/app/_lib/ui/burza";
import {initials} from "@/app/_lib/ui/text";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {mapLinkProps} from "@/app/_ui/gathering/Gathering";
import {buttonBase, ellipsis} from "@/app/_ui/sp";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import MapRoundedIcon from "@mui/icons-material/MapRounded";
import PlaceRoundedIcon from "@mui/icons-material/PlaceRounded";
import {Box, Skeleton} from "@mui/material";
import React from "react";

// Where a tournament gathers, on its navy cards outside Početna (Turniri, the tournament's page; Početna's blue card has
// its own row, BlueCard.tsx): a pin, "19:30 · Caffe bar Kartaš", the address, and Karta when the place has a link (it
// opens Google Maps in a new tab or the Maps app). label: over the row ("Lokacija").
export function GatheringRow({time, place, label}: {time: string | null | undefined; place: NightLocation; label?: string}) {
  const lines = [place.address];
  const title = gatheringLabel(time, place);
  const map = place.url && isSafeUrl(place.url) ? place.url : null;
  const row = (
    <Box sx={{display: "flex", alignItems: "center", gap: "10px", p: "10px 10px 10px 12px", borderRadius: "14px", background: tint.creamOnNavy[16]}}>
      <PlaceRoundedIcon aria-hidden sx={{flex: "none", fontSize: 22, color: color.cream}} />
      <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "1px"}}>
        <Box component="span" sx={{fontSize: 15, fontWeight: 700, lineHeight: 1.3, overflowWrap: "anywhere"}}>
          {title}
        </Box>
        {lines.filter(Boolean).map((line) => (
          <Box key={line} component="span" sx={{fontSize: 13, lineHeight: 1.3, color: color.cream, overflowWrap: "anywhere"}}>
            {line}
          </Box>
        ))}
      </Box>
      {map && (
        <Box
          component="a"
          {...mapLinkProps(map)}
          aria-label={`Karta: ${place.name}`}
          sx={{...buttonBase, flex: "none", height: 44, display: "flex", alignItems: "center", gap: "6px", px: "14px", borderRadius: "22px", background: color.white, color: color.navy, fontSize: 14, fontWeight: 700, textDecoration: "none", "& svg": {fontSize: 20}}}
        >
          <MapRoundedIcon aria-hidden />
          Karta
        </Box>
      )}
    </Box>
  );
  if (!label) return row;
  return (
    <Box sx={{display: "flex", flexDirection: "column", gap: "6px"}}>
      <Box component="span" sx={{fontSize: 11, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.cream}}>
        {label}
      </Box>
      {row}
    </Box>
  );
}

// While the player's leagues load: the card's frame, so Početna doesn't jump
export function NextNightPlaceholder() {
  const bar = {bgcolor: tint.creamOnNavy[16]};
  return (
    <Box role="status" aria-label="Učitavanje" sx={{flex: "none", minHeight: 200, boxSizing: "border-box", borderRadius: "24px", background: color.navy, p: "18px", display: "flex", flexDirection: "column", gap: "14px", boxShadow: shadow.hero}}>
      <Skeleton variant="text" width={140} height={20} sx={bar} />
      <Skeleton variant="text" width={190} height={40} sx={bar} />
      <Skeleton variant="text" width={220} height={24} sx={bar} />
      <Skeleton variant="rounded" height={52} sx={{...bar, borderRadius: "14px", mt: "auto"}} />
    </Box>
  );
}

// Burza igrača: how many teams need a player (opening Burza on Zamjene), and how many ads there are in all
export function BurzaHomeCard({posts}: {posts: BurzaPost[] | null}) {
  // other teams' requests, one per team
  const teams = teamsAsking(posts ?? []).map((t) => t.name);
  const asking = teams.length > 0;
  const shown = teams.slice(0, 2);
  const more = teams.length - shown.length;
  return (
    <Box
      component={TransitionLink}
      href="/burza?tab=zamjene"
      sx={{
        ...buttonBase,
        flex: "none",
        width: "100%",
        boxSizing: "border-box",
        borderRadius: "22px",
        background: color.white,
        color: color.ink,
        p: "16px",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        textAlign: "left",
        textDecoration: "none",
        boxShadow: shadow.card,
        transition: "transform 120ms ease",
        "&:active": {transform: "scale(.98)"},
      }}
    >
      <Box sx={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px"}}>
        <Box component="span" sx={{display: "flex", alignItems: "center", gap: "6px", fontSize: 12.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.navy, whiteSpace: "nowrap", "& svg": {fontSize: 20}}}>
          <GroupsRoundedIcon aria-hidden />
          Burza igrača
        </Box>
        {posts && (
          <Box component="span" sx={{fontSize: 13, fontWeight: 600, color: color.navy}}>
            {adCount(posts.length)}
          </Box>
        )}
      </Box>
      <Box sx={{display: "flex", alignItems: "center", gap: "12px"}}>
        {asking && (
          <Box aria-hidden sx={{display: "flex", flex: "none"}}>
            {shown.map((name, i) => (
              <Bubble key={name} bg={i === 0 ? color.cream : color.hairline} ring={i > 0}>
                {initials(name)}
              </Bubble>
            ))}
            {more > 0 && (
              <Bubble bg={color.paper} ring>
                +{more}
              </Bubble>
            )}
          </Box>
        )}
        <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
          <Box component="span" sx={{fontFamily: font.display, fontSize: 19, fontWeight: 800, lineHeight: 1.15, color: color.ink}}>
            {posts == null ? <Skeleton width={180} /> : asking ? teamsLooking(teams.length) : "Nitko ne traži zamjenu"}
          </Box>
          {/* who is asking; with nobody asking there is nothing to list (the card opens the empty Zamjene tab) */}
          {(posts == null || asking) && (
            <Box component="span" sx={{fontSize: 13, color: color.muted, ...ellipsis}}>
              {posts == null ? <Skeleton width={140} /> : namesAndMore(teams)}
            </Box>
          )}
        </Box>
        <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 26, color: color.navy}} />
      </Box>
      <Box component="span" sx={{fontSize: 15, lineHeight: 1.4, color: color.ink}}>
        {asking || posts == null ? "Možeš li uskočiti ili znaš nekoga tko može?" : "Objavi oglas kad tebi zatreba igrač ili partner."}
      </Box>
    </Box>
  );
}

function Bubble({bg, ring, children}: {bg: string; ring: boolean; children: React.ReactNode}) {
  return (
    <Box component="span" sx={{ml: ring ? "-9px" : 0, display: "flex", borderRadius: "50%", boxShadow: ring ? `0 0 0 2.5px ${color.white}` : "none"}}>
      <Box component="span" sx={{width: 34, height: 34, flex: "none", borderRadius: "50%", background: bg, color: color.navy, fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center"}}>
        {children}
      </Box>
    </Box>
  );
}

