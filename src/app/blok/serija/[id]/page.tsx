"use client";

import {getBlokLineupAPI, nextTeamGameAPI} from "@/app/_fetchers/blok";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {useRead} from "@/app/_ui/blok/data";
import {BlokLineup} from "@/app/_ui/blok/Lineup";
import {BlokSubPage} from "@/app/_ui/blok/Settings";
import {CenteredSpinner, ErrorNote} from "@/app/_ui/sp";
import {useParams} from "next/navigation";
import {useState} from "react";

// Nova partija of a team serija (Nastavi seriju, or Nova partija on its win screen): Tko igra ovu partiju? with the
// last partija's players suggested (canvas BlokPoziv), then Započni igru. Needs a login; a player of either team.
export default function BlokSeriesNextPage() {
  const router = useTransitionRouter();
  const seriesId = Number(useParams<{id: string}>().id);
  const {data: lineup, error, reload} = useRead(() => getBlokLineupAPI({seriesId}), [seriesId]);
  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const start = async (players: [[number, number], [number, number]]) => {
    setBusy(true);
    setStartError(null);
    try {
      const {gameId} = await nextTeamGameAPI(seriesId, players);
      router.replace(`/blok/partija/${gameId}`);
    } catch (e) {
      setStartError(e instanceof Error ? e.message : "Partija nije započeta.");
      setBusy(false);
    }
  };

  return (
    <BlokSubPage title="Nova partija" gap={12}>
      {error ? <ErrorNote onRetry={reload}>{error}</ErrorNote> : !lineup ? <CenteredSpinner /> : <BlokLineup lineup={lineup} fromLastGame busy={busy} error={startError} onStart={start} />}
    </BlokSubPage>
  );
}
