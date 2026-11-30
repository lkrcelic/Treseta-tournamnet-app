"use client";

import {addBlokHandAPI, editBlokHandAPI} from "@/app/_fetchers/blok";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {useBlokGame} from "@/app/_ui/blok/data";
import {BlokHandEntry, sideParam} from "@/app/_ui/blok/HandEntry";
import {takeEntryFromBoard} from "@/app/_ui/blok/Scorepad";
import {CenteredSpinner, ErrorNote, Screen} from "@/app/_ui/sp";
import {useParams, useSearchParams} from "next/navigation";
import {useEffect} from "react";

// Upis igre of a team partija (canvas BlokUpisIgre): a new hand, a correction (?igra=<hand>), or with a side picked
// (?strana=1). A hand saved from the other team's phone meanwhile makes it ask first. Saving goes back to the scorepad.
export default function BlokGameHandPage() {
  const router = useTransitionRouter();
  const isDesktop = useIsDesktop();
  const q = useSearchParams();
  const gameId = Number(useParams<{id: string}>().id);
  const {view, error, reload} = useBlokGame(gameId);
  const igra = q.get("igra");
  const handId = igra == null ? null : Number(igra);
  const base = `/blok/partija/${gameId}`;
  const back = () => (takeEntryFromBoard() ? router.back() : router.replace(base, "back"));

  useEffect(() => {
    if (isDesktop) router.router.replace("/");
    else if (view?.winner != null) router.router.replace(base);
  }, [isDesktop, view, router, base]);

  if (isDesktop) return null;
  if (error && !view)
    return (
      <Screen>
        <ErrorNote onRetry={reload}>{error.text}</ErrorNote>
      </Screen>
    );
  if (!view)
    return (
      <Screen fill>
        <CenteredSpinner />
      </Screen>
    );
  return (
    <BlokHandEntry
      view={view}
      handId={handId}
      side={sideParam(q.get("strana"))}
      onBack={back}
      onSave={async (hand, expected) => {
        if (handId != null) await editBlokHandAPI(handId, hand);
        else await addBlokHandAPI(gameId, hand, expected);
        back();
      }}
    />
  );
}
