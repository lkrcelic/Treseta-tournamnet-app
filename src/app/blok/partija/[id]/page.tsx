"use client";

import {finishBlokGameAPI} from "@/app/_fetchers/blok";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import {newSeriesHref} from "@/app/_lib/blok/view";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {useBlokGame} from "@/app/_ui/blok/data";
import {BlokScorepad} from "@/app/_ui/blok/Scorepad";
import {BlokWinScreen} from "@/app/_ui/blok/WinScreen";
import {CenteredSpinner, ErrorNote, Screen} from "@/app/_ui/sp";
import {useParams} from "next/navigation";
import {useEffect, useState} from "react";

// A team partija (canvas BlokSpEkipe, BlokSpEkipeKraj) and, once finished, its win screen (BlokKraj, BlokKrajCrveni,
// BlokKrajUkupno), which Blok's serija row and Povijest open too (DECISIONS 125). Every player of either team plays it (answer 23); the other phone's hands come in every 15 s.
// Needs a login; the computer goes to its Početna (answer 15).
export default function BlokGamePage() {
  const router = useTransitionRouter();
  const isDesktop = useIsDesktop();
  const gameId = Number(useParams<{id: string}>().id);
  const {view, error, reload} = useBlokGame(gameId);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);

  useEffect(() => {
    if (isDesktop) router.router.replace("/");
  }, [isDesktop, router]);

  const finish = async () => {
    setFinishing(true);
    setFinishError(null);
    try {
      await finishBlokGameAPI(gameId);
      await reload();
    } catch (e) {
      setFinishError(e instanceof Error ? e.message : "Partija nije završena.");
    }
    setFinishing(false);
  };

  if (isDesktop) return null;
  if (error && !view) {
    // a partija that isn't there or isn't the player's: nothing to retry
    const refused = error.status === 404 || error.status === 403;
    return (
      <Screen>
        <ErrorNote onRetry={refused ? undefined : reload}>{error.text}</ErrorNote>
      </Screen>
    );
  }
  if (!view)
    return (
      <Screen fill>
        <CenteredSpinner />
      </Screen>
    );
  if (view.winner != null) {
    // Nova partija: Tko igra for the serija's next one; Nova serija: the same two teams with this serija's settings
    return <BlokWinScreen view={view} onNewGame={() => router.push(`/blok/serija/${view.series.id}`)} newGameBusy={false} error={null} newSeriesHref={newSeriesHref(view.series)} />;
  }
  return <BlokScorepad view={view} base={`/blok/partija/${gameId}`} onFinish={finish} finishing={finishing} finishError={finishError} />;
}
