"use client";

import {PlayerTabPage} from "@/app/_ui/shell/PlayerTabPage";
import NatjecanjaList from "@/app/_ui/natjecanja/NatjecanjaList";
import {Suspense} from "react";

// Natjecanja, the player's second tab on the phone (REDESIGN_PLAN.md package 3): leagues and tournaments in one list,
// Tvoje · Sljedeće · Uživo · Završeno. Public, like the tournaments and the leagues. The computer goes to its Turniri.
export default function NatjecanjaPage() {
  return (
    <PlayerTabPage tab="natjecanja" title="Natjecanja" desktopHref="/turniri">
      {/* the tab is read from the address (?prikaz=) */}
      <Suspense>
        <NatjecanjaList />
      </Suspense>
    </PlayerTabPage>
  );
}
