"use client";

import {TransitionLink} from "@/app/_lib/viewTransitions";
import {color} from "@/app/_styles/tokens";
import {mergeSx} from "@/app/_ui/sp";
import {Box, SxProps, Theme} from "@mui/material";
import React from "react";

// A team's name in an admin list whose row has its own buttons (Prijave, Upravljanje ligom): the name alone opens the
// team's page, so the row's switches and buttons keep working; it looks like the name it replaces, underlined on hover
export function TeamNameLink({teamId, sx, children}: {teamId: number; sx?: SxProps<Theme>; children: React.ReactNode}) {
  return (
    <Box
      component={TransitionLink}
      href={`/teams/${teamId}`}
      sx={mergeSx({color: "inherit", textDecoration: "none", borderRadius: "4px", "&:hover": {textDecoration: "underline"}, "&:focus-visible": {outline: `2px solid ${color.navy}`, outlineOffset: "2px"}}, sx)}
    >
      {children}
    </Box>
  );
}
