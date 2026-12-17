"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import type {NavStackControls} from "@/app/_lib/navStack";
import {Box} from "@mui/material";
import React from "react";
import {PageBar} from "./PageBar";
import {StackTopBar} from "./StackTopBar";
import {Display} from "./Text";

// The top of a player's page that the computer shows too, in a phone-wide column (the tournament pages through
// PlayerFrame, a table's Pregled stola). The redesign is for the phone only (REDESIGN_PLAN.md answer 15): the phone gets
// the top row (PageBar: Natrag, the title, Početna), the computer keeps what it had, the stacked top bar with the page's
// kind as its eyebrow and, when the page has one, the big title under it.
// kind: "Turniri", "Turnir", "Stol"; title: the page's own name (its h1 in both); none for a page whose hero is the h1.
// right: what the phone's row has before Početna (Podijeli on a finished competition, DECISIONS 176)
export function PlayerPageTop({nav, kind, title, size = 30, right}: {nav: NavStackControls; kind: string; title?: React.ReactNode; size?: number; right?: React.ReactNode}) {
  const isDesktop = useIsDesktop();
  if (!isDesktop) return <PageBar title={title ?? kind} heading={title != null} nav={nav} right={right} />;
  return (
    <>
      <StackTopBar eyebrow={kind} nav={nav} />
      {title != null && (
        <Box sx={{px: "4px"}}>
          <Display size={size} sx={{lineHeight: 1.05}}>
            {title}
          </Display>
        </Box>
      )}
    </>
  );
}
