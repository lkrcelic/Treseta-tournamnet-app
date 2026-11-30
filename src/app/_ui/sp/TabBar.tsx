"use client";

import {startNavStack} from "@/app/_lib/navStack";
import {pathOfHref, plainClick, TransitionLink} from "@/app/_lib/viewTransitions";
import {color, tint} from "@/app/_styles/tokens";
import {buttonBase} from "@/app/_ui/sp/base";
import {Box} from "@mui/material";
import React from "react";

// dot: a red dot on the icon, and its words after the label for a screen reader (the Natjecanja tab while the player plays)
export type TabBarItem<K extends string> = {key: K; label: string; href: string; icon: React.ReactNode; iconOn: React.ReactNode; dot?: string};

// The bar's height above the safe area (the home indicator)
const BAR = 58;

// A bottom bar of tabs on the phone: the management bar (AdminTabBar, admin-mobile design) and the player's
// (PlayerTabBar, "Belatronika — navigacija"). It is on the screens its tabs open; the screens under them have Back
// instead. Each tab starts the page stack afresh, like the desktop menu. A spacer of the bar's height keeps the end
// of the page clear of it (put it last in the screen).
export function TabBar<K extends string>({label, tabs, active}: {label: string; tabs: TabBarItem<K>[]; active: K}) {
  return (
    <>
      <Box aria-hidden sx={{flex: "none", height: `calc(${BAR}px + max(10px, env(safe-area-inset-bottom)))`}} />
      <Box
        component="nav"
        aria-label={label}
        sx={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 20,
          background: color.white,
          borderTop: `1px solid ${tint.navy[10]}`,
          pt: "6px",
          pb: "max(10px, env(safe-area-inset-bottom))",
        }}
      >
        <Box component="ul" sx={{listStyle: "none", m: "0 auto", p: "0 8px", maxWidth: 560, display: "flex", boxSizing: "border-box"}}>
          {tabs.map((t) => {
            const on = t.key === active;
            return (
              <Box component="li" key={t.key} sx={{flex: 1, minWidth: 0, display: "flex"}}>
                <Box
                  component={TransitionLink}
                  href={t.href}
                  direction="morph"
                  aria-current={on ? "page" : undefined}
                  aria-label={t.dot ? `${t.label}, ${t.dot}` : undefined}
                  onClick={(e: React.MouseEvent) => {
                    // a tab starts the page stack: the page it opens has no Back (a new tab is left alone)
                    if (plainClick(e)) startNavStack(pathOfHref(t.href), window.location.pathname);
                  }}
                  sx={{
                    ...buttonBase,
                    flex: 1,
                    minWidth: 0,
                    height: BAR - 6,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "2px",
                    textDecoration: "none",
                    fontSize: 12,
                    fontWeight: on ? 700 : 600,
                    color: on ? color.ink : color.muted,
                    borderRadius: "12px",
                  }}
                >
                  <Box
                    component="span"
                    aria-hidden
                    sx={{
                      // six tabs on a 360 px phone leave each about 57 px: the pill fits inside its tab
                      width: "min(56px, 100%)",
                      height: 30,
                      borderRadius: "15px",
                      background: on ? color.cream : "transparent",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      transition: "background 160ms ease",
                      position: "relative",
                      "& svg": {fontSize: 24},
                    }}
                  >
                    {on ? t.iconOn : t.icon}
                    {t.dot && <Box component="span" sx={{position: "absolute", top: "2px", right: "12px", width: 9, height: 9, boxSizing: "content-box", borderRadius: "50%", background: color.red, border: `2px solid ${color.white}`}} />}
                  </Box>
                  {t.label}
                </Box>
              </Box>
            );
          })}
        </Box>
      </Box>
    </>
  );
}
