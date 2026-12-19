"use client";

import {setBlokDealingAPI} from "@/app/_fetchers/blok";
import {useBlokGame} from "@/app/_ui/blok/data";
import {DealerScreen} from "@/app/_ui/blok/Dealer";
import {CenteredSpinner, ErrorNote, Screen} from "@/app/_ui/sp";
import {useParams} from "next/navigation";

// Tko miješa sljedeću igru? of a team partija (dizajn B): opened from the scorepad's table, saved for both teams'
// phones. Needs a login.
export default function BlokGameDealerPage() {
  const gameId = Number(useParams<{id: string}>().id);
  const {view, error, reload} = useBlokGame(gameId);
  if (error && !view)
    return (
      <Screen>
        <ErrorNote onRetry={error.status === 404 || error.status === 403 ? undefined : reload}>{error.text}</ErrorNote>
      </Screen>
    );
  if (!view)
    return (
      <Screen fill>
        <CenteredSpinner />
      </Screen>
    );
  return <DealerScreen view={view} base={`/blok/partija/${gameId}`} onSave={(dealer, dir) => setBlokDealingAPI(gameId, dealer, dir)} />;
}
