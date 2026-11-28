"use client";

import {PlayerTabPage} from "@/app/_ui/shell/PlayerTabPage";
import TournamentsOverview from "@/app/_ui/tournaments/TournamentsOverview";

// Natjecanja, the player's second tab on the phone. Until package 3 of REDESIGN_PLAN.md (one list of leagues and
// tournaments, Tvoje · Sljedeće · Uživo · Završeno) it holds today's Turniri. Public, like the tournaments. The
// computer goes to its Turniri.
export default function NatjecanjaPage() {
  return (
    <PlayerTabPage tab="natjecanja" title="Natjecanja" desktopHref="/turniri">
      <TournamentsOverview />
    </PlayerTabPage>
  );
}
