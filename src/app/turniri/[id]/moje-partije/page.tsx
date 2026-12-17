"use client";

import {TournamentGamesPage} from "@/app/_ui/zavrseno/MojePartije";
import {useParams} from "next/navigation";

// Moje partije of a tournament: the player's team's tables, Kolo by Kolo (DECISIONS 176)
export default function TournamentGames() {
  const params = useParams<{id: string}>();
  return <TournamentGamesPage id={Number(params.id)} />;
}
