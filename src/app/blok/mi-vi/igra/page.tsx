"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {useMiVi} from "@/app/_ui/blok/data";
import {BlokHandEntry, sideParam} from "@/app/_ui/blok/HandEntry";
import {takeEntryFromBoard} from "@/app/_ui/blok/Scorepad";
import {CenteredSpinner, ErrorNote, Screen} from "@/app/_ui/sp";
import {useSearchParams} from "next/navigation";
import {useEffect} from "react";

// Upis igre of Mi · Vi (canvas BlokUpisIgre): a new hand, a correction (?igra=<hand>), or with a side picked
// (?strana=1). Saving goes back to the scorepad.
export default function MiViHandPage() {
  const router = useTransitionRouter();
  const isDesktop = useIsDesktop();
  const q = useSearchParams();
  const miVi = useMiVi();
  const igra = q.get("igra");
  const handId = igra == null ? null : Number(igra);

  const back = () => (takeEntryFromBoard() ? router.back() : router.replace("/blok/mi-vi", "back"));
  useEffect(() => {
    if (isDesktop) router.router.replace("/");
    // nothing to enter a hand into: a finished partija or no Mi · Vi
    else if (miVi.view === null || miVi.view?.winner != null) router.router.replace("/blok/mi-vi");
  }, [isDesktop, miVi.view, router]);

  if (isDesktop) return null;
  if (miVi.error)
    return (
      <Screen>
        <ErrorNote onRetry={miVi.reload}>{miVi.error}</ErrorNote>
      </Screen>
    );
  if (!miVi.view)
    return (
      <Screen fill>
        <CenteredSpinner />
      </Screen>
    );
  return (
    <BlokHandEntry
      view={miVi.view}
      handId={handId}
      side={sideParam(q.get("strana"))}
      onBack={back}
      onSave={async (hand, expected) => {
        if (handId != null) await miVi.editHand(handId, hand);
        else await miVi.addHand(hand, expected);
        back();
      }}
    />
  );
}
