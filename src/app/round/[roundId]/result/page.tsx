"use client";

import {getAllMatchesByRoundIdAPI} from "@/app/_fetchers/match/getAllByRoundId";
import {getRoundDataAPI} from "@/app/_fetchers/round/getOne";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useRoundStore from "@/app/_store/RoundStore";
import {color, tint} from "@/app/_styles/tokens";
import {ActionBar, CenteredSpinner, DesktopShell, ErrorNote, OutlineButton, PageBar, PrimaryButton, Screen} from "@/app/_ui/sp";
import RoundResultCards from "@/app/ongoing-match/ui/RoundResultCards";
import useMatchSides from "@/app/ongoing-match/ui/useMatchSides";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import {Box} from "@mui/material";
import {useParams} from "next/navigation";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import React, {useCallback, useEffect, useState} from "react";

type FinishedMatch = {id?: number; player_pair1_score: number; player_pair2_score: number};

// "Kraj kola": round wins per team and the score of each match. A tournament's table also leads to its Poredak i
// rezultati, where the player sees the Kolo's other tables and the standings until the next Kolo is out.
export default function RoundResultPage() {
  const router = useTransitionRouter();
  const {roundId} = useParams<{roundId: string}>();
  const isDesktop = useIsDesktop();
  const setRoundData = useRoundStore((s) => s.setRoundData);
  const sides = useMatchSides();
  const [matches, setMatches] = useState<FinishedMatch[] | null>(null);
  const [tournamentId, setTournamentId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [round, list] = await Promise.all([getRoundDataAPI(Number(roundId)), getAllMatchesByRoundIdAPI(Number(roundId))]);
      setRoundData(round);
      setTournamentId(round.tournament_id ?? null);
      setMatches(Array.isArray(list) ? (list as FinishedMatch[]) : []);
    } catch {
      setError("Rezultat kola nije moguće učitati.");
    }
  }, [roundId, setRoundData]);

  useEffect(() => {
    load();
  }, [load]);

  const home = (
    <Box sx={{mt: "auto", display: "flex", flexDirection: "column", gap: "10px"}}>
      {tournamentId != null && (
        <OutlineButton onClick={() => router.push(`/turniri/${tournamentId}/poredak`)} sx={{borderWidth: "1.5px", borderColor: tint.navy[25], background: color.white}}>
          <EmojiEventsRoundedIcon sx={{fontSize: 22}} />
          Poredak i rezultati
        </OutlineButton>
      )}
      {/* the phone's top row has Početna, so its last button only ends the round (the canvas's win screens end with
          Gotovo, DECISIONS 108); the computer keeps Početni zaslon */}
      <PrimaryButton icon={isDesktop ? <HomeRoundedIcon /> : undefined} onClick={() => router.push("/", "back")}>
        {isDesktop ? "Početni zaslon" : "Gotovo"}
      </PrimaryButton>
    </Box>
  );

  let body: React.ReactNode;
  if (error) body = <ErrorNote onRetry={load}>{error}</ErrorNote>;
  else if (!matches) body = <CenteredSpinner />;
  else
    body = (
      <RoundResultCards
        names={sides.names}
        wins={sides.wins as [number, number]}
        big={isDesktop}
        matches={matches.map((m) => ({
          id: m.id,
          left: sides.left === 1 ? m.player_pair1_score : m.player_pair2_score,
          right: sides.left === 1 ? m.player_pair2_score : m.player_pair1_score,
        }))}
      />
    );

  if (isDesktop) {
    return (
      <DesktopShell active="game" eyebrow="Pobjede u kolu" title="Kraj kola">
        <Box sx={{width: "100%", maxWidth: 720, mx: "auto", display: "flex", flexDirection: "column", gap: "14px", flex: 1}}>
          {body}
          {home}
        </Box>
      </DesktopShell>
    );
  }

  return (
    <Screen>
      {/* package 1b: Back, the title and Home on top, the way on at the bottom (as the canvas's win screen ends with
          Gotovo). Back goes to Početna too: the match behind this page is over, and opening it again lands here */}
      <PageBar title="Kraj kola" nav={{canGoBack: true, previousLabel: null, back: () => router.push("/", "back"), home: () => router.push("/", "back")}} />
      <Box sx={{px: "4px", mt: "-6px", fontSize: 13, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.navy}}>Pobjede u kolu</Box>
      {body}
      <ActionBar>{home}</ActionBar>
    </Screen>
  );
}

