"use client";

import {useEffect, useState} from "react";

// Potvrda dolaska in the league (DECISIONS #73) on Početna's blue card (BlueCard.tsx, DECISIONS 117): the clock the
// card's window follows. The boxes themselves are the blue card's, the same for a league and a tournament (Claude
// Design 01 A). Treseta: no league bans, so no Zabrana box (BELA_SYNC.md · Tu smo without the bans).

// The time now, again every 20 s, so the window opens and the night starts on screen by themselves
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 20_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}
