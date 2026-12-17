"use client";

import {LeagueGamesPage} from "@/app/_ui/zavrseno/MojePartije";
import {useParams} from "next/navigation";

// Moje partije of a league: the player's team's tables through every night (DECISIONS 176)
export default function LeagueGames() {
  const params = useParams<{leagueId: string}>();
  return <LeagueGamesPage leagueId={Number(params.leagueId)} />;
}
