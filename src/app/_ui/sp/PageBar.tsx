"use client";

import type {NavStackControls} from "@/app/_lib/navStack";
import {color, DESKTOP_MIN_WIDTH, font} from "@/app/_styles/tokens";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import {Box, SxProps, Theme} from "@mui/material";
import React from "react";
import {ellipsis, mergeSx} from "./base";
import {IconCircleButton} from "./Buttons";

// The top row of a player's page under the tabs ("Belatronika — navigacija": Nova partija, Mi · Vi, Ekipe 4;
// REDESIGN_PLAN.md package 1b, answers 26–28): a round Back, the page's short title next to it, whatever the page puts
// on the right (Podijeli, Moji oglasi, Što znače stupci?) and Home. Back follows the page stack and, with no page to go
// back to (a shared link), goes to the page's parent or Početna (useNavStack's fallback). heading: the title is the
// page's h1; a page about one team, player or tournament keeps its big name under the row as the h1, and the row
// only says what kind of page it is ("Ekipa", "Turnir"). It sits 14 px from the screen edges, 6 px wider than the
// Screen's 20 px gutter, as StackTopBar did, so the title lines up with the cards below. centered: the title sits in
// the middle of the row whatever the two sides hold (Blok's scorepad: Back on the left, Restart and Home on the right).
export function PageBar({
  title,
  nav,
  heading = true,
  right,
  centered = false,
  sx,
}: {
  title: React.ReactNode;
  nav: NavStackControls;
  heading?: boolean;
  right?: React.ReactNode;
  centered?: boolean;
  sx?: SxProps<Theme>;
}) {
  if (centered) {
    // three columns, the two sides equal (1fr each, never narrower than their buttons), so the middle is the row's centre
    return (
      <Box
        component="header"
        sx={mergeSx({flex: "none", display: "grid", gridTemplateColumns: "minmax(max-content,1fr) minmax(0,max-content) minmax(max-content,1fr)", alignItems: "center", gap: "10px", mx: "-6px", minHeight: 44}, sx)}
      >
        <IconCircleButton label="Natrag" size={44} onClick={nav.back} sx={{"& svg": {fontSize: 26}}}>
          <ChevronLeftRoundedIcon />
        </IconCircleButton>
        <Box
          component={heading ? "h1" : "span"}
          sx={{minWidth: 0, m: 0, textAlign: "center", fontFamily: font.display, fontSize: 24, fontWeight: 800, lineHeight: 1.15, letterSpacing: "-.01em", color: color.ink, ...ellipsis}}
        >
          {title}
        </Box>
        <Box sx={{display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "10px"}}>
          {right}
          <IconCircleButton label="Početna" size={44} onClick={nav.home} sx={{"& svg": {fontSize: 22}}}>
            <HomeRoundedIcon />
          </IconCircleButton>
        </Box>
      </Box>
    );
  }
  return (
    <Box component="header" sx={mergeSx({flex: "none", display: "flex", alignItems: "center", gap: "10px", mx: "-6px", minHeight: 44}, sx)}>
      <IconCircleButton label="Natrag" size={44} onClick={nav.back} sx={{"& svg": {fontSize: 26}}}>
        <ChevronLeftRoundedIcon />
      </IconCircleButton>
      <Box
        component={heading ? "h1" : "span"}
        sx={{flex: 1, minWidth: 0, m: 0, pl: "2px", fontFamily: font.display, fontSize: 24, fontWeight: 800, lineHeight: 1.15, letterSpacing: "-.01em", color: color.ink, ...ellipsis}}
      >
        {title}
      </Box>
      {right}
      <IconCircleButton label="Početna" size={44} onClick={nav.home} sx={{"& svg": {fontSize: 22}}}>
        <HomeRoundedIcon />
      </IconCircleButton>
    </Box>
  );
}

// The page's main action at the bottom of the screen (the canvas's Dalje, Kreni; package 1b): full width, above the
// safe area, with the content scrolling under it. Put it last in a Screen: on a screen that fills the phone (Screen
// fill, a ScrollArea above it) it simply closes the column; on a page that scrolls as a whole it sticks to the bottom
// while the page scrolls and sits at the bottom of a short page. note: a short line above the action ("Nije
// rejtingirano"); children: the action, or a quiet second action above the main one.
export function ActionBar({children, note, sx}: {children: React.ReactNode; note?: React.ReactNode; sx?: SxProps<Theme>}) {
  return (
    <Box
      sx={mergeSx(
        {
          flex: "none",
          position: "sticky",
          bottom: 0,
          zIndex: 5,
          mt: "auto",
          // to the screen's edges and its bottom, over Screen's own gutter and bottom padding
          mx: "-20px",
          mb: "calc(-24px - env(safe-area-inset-bottom))",
          px: "20px",
          pt: "12px",
          pb: "calc(16px + env(safe-area-inset-bottom))",
          // the list fades out under the action instead of being cut by a line
          background: `linear-gradient(to bottom, transparent, ${color.paper} 12px)`,
          display: "flex",
          flexDirection: "column",
          gap: "10px",
          // the computer shows a player's page in a phone-wide column of its own frame: there it is the column's end
          [`@media (min-width: ${DESKTOP_MIN_WIDTH}px)`]: {position: "static", mx: 0, mb: 0, px: 0, pb: 0, background: "none"},
        },
        sx
      )}
    >
      {note && (
        <Box component="p" sx={{m: 0, textAlign: "center", fontSize: 13, color: color.muted}}>
          {note}
        </Box>
      )}
      {children}
    </Box>
  );
}
